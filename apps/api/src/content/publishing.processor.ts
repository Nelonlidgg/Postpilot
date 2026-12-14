
import { Logger } from '@nestjs/common';

import {
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import type { Job } from 'bullmq';

import {
  ContentStatus,
  SocialConnectionStatus,
} from '../generated/prisma/enums.js';

import { PrismaService } from '../prisma/prisma.service.js';

import {
  CONTENT_QUEUE,
  SCAN_JOB,
} from './publishing-scheduler.service.js';

@Processor(CONTENT_QUEUE, {
  concurrency: 1,
})
export class PublishingProcessor extends WorkerHost {
  private readonly logger = new Logger(
    PublishingProcessor.name,
  );

  constructor(
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== SCAN_JOB) {
      throw new Error(
        `Unknown publishing job: ${job.name}`,
      );
    }

    const duePosts =
      await this.prisma.contentPost.findMany({
        where: {
          status: ContentStatus.SCHEDULED,
          scheduledAt: {
            lte: new Date(),
          },
        },
        select: {
          id: true,
          title: true,
          scheduledAt: true,
          socialAccountId: true,
          socialAccount: {
            select: {
              status: true,
              provider: true,
            },
          },
        },
        orderBy: {
          scheduledAt: 'asc',
        },
        take: 100,
      });

    for (const post of duePosts) {
      const now = new Date();

      if (
        !post.socialAccountId ||
        post.socialAccount?.status !==
          SocialConnectionStatus.CONNECTED
      ) {
        const result =
          await this.prisma.contentPost.updateMany({
            where: {
              id: post.id,
              status: ContentStatus.SCHEDULED,
              scheduledAt: {
                lte: now,
              },
            },
            data: {
              status: ContentStatus.FAILED,
              lastPublishError:
                'The connected social account is unavailable.',
            },
          });

        if (result.count > 0) {
          this.logger.warn(
            `Content ${post.id} could not be processed: channel unavailable`,
          );
        }

        continue;
      }

      /*
       * MOCK PUBLISHING
       *
       * No request is sent to YouTube.
       * No video is uploaded.
       * No OAuth token is read.
       *
       * This records a successful local simulation.
       */

      const result =
        await this.prisma.contentPost.updateMany({
          where: {
            id: post.id,
            status: ContentStatus.SCHEDULED,
            scheduledAt: {
              lte: now,
            },
            socialAccountId:
              post.socialAccountId,
          },
          data: {
            status: ContentStatus.SIMULATED,
            processedAt: now,
            lastPublishError: null,
          },
        });

      if (result.count > 0) {
        this.logger.log(
          `Mock publication completed for content ${post.id}`,
        );
      }
    }
  }

  @OnWorkerEvent('failed')
  onFailed(
    job: Job | undefined,
    error: Error,
  ) {
    this.logger.error(
      `Publishing scan ${job?.id ?? 'unknown'} failed: ${error.message}`,
    );
  }
}
