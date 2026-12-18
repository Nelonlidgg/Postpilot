
import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { ContentStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

import {
  CONTENT_QUEUE,
} from './publishing-scheduler.service.js';

export const PUBLISH_POST_JOB = 'publish-post';

export interface PublishPostJobData {
  postId: string;
  scheduledAt: string;
}

const MAX_ATTEMPTS = 3;
const RETRY_RECOVERY_GRACE_MS = 60_000;

@Injectable()
export class PublishingDispatchService {
  private readonly logger = new Logger(
    PublishingDispatchService.name,
  );

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(CONTENT_QUEUE)
    private readonly queue: Queue,
  ) {}

  async dispatchDuePosts(): Promise<number> {
    const now = new Date();

    // Recover abandoned PROCESSING records first.
    await this.recoverStalePosts(now);

    const duePosts =
      await this.prisma.contentPost.findMany({
        where: {
          status: ContentStatus.SCHEDULED,
          scheduledAt: { lte: now },
        },
        select: {
          id: true,
          scheduledAt: true,
          attemptCount: true,
        },
        orderBy: {
          scheduledAt: 'asc',
        },
        take: 100,
      });

    let submissions = 0;

    for (const post of duePosts) {
      if (!post.scheduledAt) {
        continue;
      }

      // attemptCount changes after an interrupted
      // attempt. Recovery therefore receives a new
      // queue ID instead of reusing the original.
      const jobId = [
        'publish',
        post.id,
        post.scheduledAt.getTime(),
        post.attemptCount,
      ].join('-');

      const data: PublishPostJobData = {
        postId: post.id,
        scheduledAt:
          post.scheduledAt.toISOString(),
      };

      await this.queue.add(
        PUBLISH_POST_JOB,
        data,
        {
          jobId,
          attempts: MAX_ATTEMPTS,
          backoff: {
            type: 'exponential',
            delay: 2_000,
          },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      );

      submissions++;
    }

    if (submissions > 0) {
      this.logger.debug(
        `Submitted ${submissions} publishing candidate(s)`,
      );
    }

    return submissions;
  }

  async recoverStalePosts(
    now = new Date(),
  ): Promise<number> {
    const graceCutoff = new Date(
      now.getTime() - RETRY_RECOVERY_GRACE_MS,
    );

    const stalePosts =
      await this.prisma.contentPost.findMany({
        where: {
          status: ContentStatus.PROCESSING,
          OR: [
            // A worker's ownership lease expired.
            {
              processingLeaseUntil: {
                lt: now,
              },
            },

            // An ordinary failed attempt released
            // ownership, but its retry never ran.
            {
              processingToken: null,
              processingLeaseUntil: null,
              OR: [
                {
                  nextRetryAt: {
                    lt: graceCutoff,
                  },
                },
                {
                  nextRetryAt: null,
                  lastAttemptAt: {
                    lt: graceCutoff,
                  },
                },
              ],
            },
          ],
        },
        select: {
          id: true,
          attemptCount: true,
          processingToken: true,
          processingLeaseUntil: true,
          nextRetryAt: true,
          lastAttemptAt: true,
          lastPublishError: true,
        },
        take: 100,
      });

    let recovered = 0;

    for (const post of stalePosts) {
      // Compare the values we actually read.
      // If another worker changed ownership,
      // the recovery update must not succeed.
      const where = {
        id: post.id,
        status: ContentStatus.PROCESSING,
        processingToken: post.processingToken,
        processingLeaseUntil:
          post.processingLeaseUntil,
        nextRetryAt: post.nextRetryAt,
        lastAttemptAt: post.lastAttemptAt,
      };

      if (post.attemptCount >= MAX_ATTEMPTS) {
        const result =
          await this.prisma.contentPost.updateMany({
            where,
            data: {
              status: ContentStatus.FAILED,
              processingToken: null,
              processingLeaseUntil: null,
              processingStartedAt: null,
              nextRetryAt: null,
              lastPublishError:
                post.lastPublishError ??
                'Publishing attempts exhausted after interruption.',
            },
          });

        if (result.count > 0) {
          this.logger.warn(
            `Content ${post.id} exhausted recovery attempts`,
          );
        }

        continue;
      }

      const result =
        await this.prisma.contentPost.updateMany({
          where,
          data: {
            status: ContentStatus.SCHEDULED,
            processingToken: null,
            processingLeaseUntil: null,
            processingStartedAt: null,
            nextRetryAt: null,
            lastPublishError:
              post.lastPublishError ??
              'Recovered interrupted publishing attempt.',
          },
        });

      if (result.count > 0) {
        recovered++;

        this.logger.warn(
          `Recovered interrupted content ${post.id}`,
        );
      }
    }

    return recovered;
  }
}
