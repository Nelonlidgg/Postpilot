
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

// The name used for individual publishing jobs.
export const PUBLISH_POST_JOB = 'publish-post';

export interface PublishPostJobData {
  postId: string;
  scheduledAt: string;
}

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

    const duePosts =
      await this.prisma.contentPost.findMany({
        where: {
          status: ContentStatus.SCHEDULED,
          scheduledAt: {
            lte: now,
          },
        },
        select: {
          id: true,
          scheduledAt: true,
        },
        orderBy: {
          scheduledAt: 'asc',
        },
        take: 100,
      });

    let dispatched = 0;

    for (const post of duePosts) {
      if (!post.scheduledAt) {
        continue;
      }

      // Include the scheduled timestamp in the ID
      // so a later rescheduling can have a new job.
      const jobId = [
        'publish',
        post.id,
        post.scheduledAt.getTime(),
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

          attempts: 3,

          backoff: {
            type: 'exponential',
            delay: 2_000,
          },

          removeOnComplete: 100,
          removeOnFail: 100,
        },
      );

      dispatched++;
    }

    if (dispatched > 0) {
      this.logger.debug(
        `Submitted ${dispatched} due content candidate(s) to the queue`,
      );
    }

    return dispatched;
  }
}
