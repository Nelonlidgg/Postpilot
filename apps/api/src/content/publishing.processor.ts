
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

import {
  PUBLISH_POST_JOB,
  PublishingDispatchService,
  type PublishPostJobData,
} from './publishing-dispatch.service.js';

@Processor(CONTENT_QUEUE, {
  concurrency: 1,
})
export class PublishingProcessor extends WorkerHost {
  private readonly logger = new Logger(
    PublishingProcessor.name,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: PublishingDispatchService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === SCAN_JOB) {
      await this.dispatcher.dispatchDuePosts();
      return;
    }

    if (job.name === PUBLISH_POST_JOB) {
      await this.processPost(
        job.data as PublishPostJobData,
      );
      return;
    }

    throw new Error(
      `Unknown publishing job: ${job.name}`,
    );
  }

  private async processPost(
    data: PublishPostJobData,
  ): Promise<void> {
    const scheduledAt = new Date(
      data.scheduledAt,
    );

    if (
      !data.postId ||
      Number.isNaN(scheduledAt.getTime())
    ) {
      throw new Error(
        'Invalid publishing job data',
      );
    }

    const post =
      await this.prisma.contentPost.findUnique({
        where: {
          id: data.postId,
        },
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          socialAccountId: true,
          socialAccount: {
            select: {
              status: true,
            },
          },
        },
      });

    // A deleted, cancelled, already processed,
    // or rescheduled post must not be processed.
    if (
      !post ||
      post.status !== ContentStatus.SCHEDULED ||
      !post.scheduledAt ||
      post.scheduledAt.getTime() !==
        scheduledAt.getTime()
    ) {
      return;
    }

    const now = new Date();

    if (post.scheduledAt > now) {
      return;
    }

    // Atomically claim the exact scheduled version.
    // Only one worker can successfully claim it.
    const claim =
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: ContentStatus.SCHEDULED,
          scheduledAt: post.scheduledAt,
        },
        data: {
          status: ContentStatus.PROCESSING,
          processingStartedAt: now,
          lastAttemptAt: now,
          attemptCount: {
            increment: 1,
          },
          lastPublishError: null,
          nextRetryAt: null,
        },
      });

    if (claim.count === 0) {
      return;
    }

    // A missing or disconnected channel is a
    // permanent failure for this attempt.
    if (
      !post.socialAccountId ||
      post.socialAccount?.status !==
        SocialConnectionStatus.CONNECTED
    ) {
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: ContentStatus.PROCESSING,
          scheduledAt: post.scheduledAt,
        },
        data: {
          status: ContentStatus.FAILED,
          processingStartedAt: null,
          lastPublishError:
            'The connected social account is unavailable.',
        },
      });

      this.logger.warn(
        `Content ${post.id} failed: channel unavailable`,
      );

      return;
    }

    // MOCK PUBLISHING ONLY.
    // No video upload or OAuth token usage.
    const result =
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: ContentStatus.PROCESSING,
          scheduledAt: post.scheduledAt,
        },
        data: {
          status: ContentStatus.SIMULATED,
          processedAt: new Date(),
          processingStartedAt: null,
          nextRetryAt: null,
          lastPublishError: null,
        },
      });

    if (result.count > 0) {
      this.logger.log(
        `Mock publication completed for content ${post.id}`,
      );
    }
  }

  @OnWorkerEvent('failed')
  onFailed(
    job: Job | undefined,
    error: Error,
  ) {
    this.logger.error(
      `Publishing job ${job?.id ?? 'unknown'} failed: ${error.message}`,
    );
  }
}
