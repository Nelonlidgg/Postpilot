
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
        job as Job<PublishPostJobData>,
      );
      return;
    }

    throw new Error(
      `Unknown publishing job: ${job.name}`,
    );
  }

  private async processPost(
    job: Job<PublishPostJobData>,
  ): Promise<void> {
    const { postId, scheduledAt: timestamp } =
      job.data;

    const scheduledAt = new Date(timestamp);

    if (
      !postId ||
      Number.isNaN(scheduledAt.getTime())
    ) {
      throw new Error(
        'Invalid publishing job data',
      );
    }

    const post =
      await this.prisma.contentPost.findUnique({
        where: { id: postId },
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          socialAccountId: true,
          socialAccount: {
            select: { status: true },
          },
        },
      });

    if (
      !post ||
      !post.scheduledAt ||
      post.scheduledAt.getTime() !==
        scheduledAt.getTime()
    ) {
      return;
    }

    // First attempt starts from SCHEDULED.
    // A BullMQ retry resumes from PROCESSING.
    const firstAttempt =
      post.status === ContentStatus.SCHEDULED;

    const retryAttempt =
      post.status === ContentStatus.PROCESSING &&
      job.attemptsMade > 0;

    if (!firstAttempt && !retryAttempt) {
      return;
    }

    const now = new Date();

    if (post.scheduledAt > now) {
      return;
    }

    const claim =
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: firstAttempt
            ? ContentStatus.SCHEDULED
            : ContentStatus.PROCESSING,
          scheduledAt: post.scheduledAt,
        },
        data: {
          status: ContentStatus.PROCESSING,
          processingStartedAt: now,
          lastAttemptAt: now,
          attemptCount: { increment: 1 },
          lastPublishError: null,
          nextRetryAt: null,
        },
      });

    if (claim.count === 0) {
      return;
    }

    // Missing/disconnected accounts are not
    // temporary publishing failures.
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
          nextRetryAt: null,
          lastPublishError:
            'The connected social account is unavailable.',
        },
      });

      this.logger.warn(
        `Content ${post.id} failed: channel unavailable`,
      );

      return;
    }

    try {
      // MOCK PUBLISHING ONLY.
      // No YouTube API request.
      // No real upload or OAuth token access.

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
    } catch (cause: unknown) {
      const error =
        cause instanceof Error
          ? cause
          : new Error(String(cause));

      const maxAttempts =
        Math.max(1, job.opts.attempts ?? 1);

      // attemptsMade counts earlier failures.
      const currentAttempt =
        job.attemptsMade + 1;

      const exhausted =
        currentAttempt >= maxAttempts;

      const backoff = job.opts.backoff;

      const baseDelay =
        backoff &&
        typeof backoff !== 'number' &&
        backoff.type === 'exponential'
          ? backoff.delay ?? 0
          : 0;

      const retryDelay =
        baseDelay *
        Math.pow(2, currentAttempt - 1);

      const retryAt = exhausted
        ? null
        : new Date(Date.now() + retryDelay);

      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: ContentStatus.PROCESSING,
          scheduledAt: post.scheduledAt,
        },
        data: {
          status: exhausted
            ? ContentStatus.FAILED
            : ContentStatus.PROCESSING,
          processingStartedAt: exhausted
            ? null
            : now,
          lastPublishError: error.message,
          nextRetryAt: retryAt,
        },
      });

      this.logger.warn(
        `Content ${post.id} attempt ${currentAttempt}/${maxAttempts} failed: ${error.message}`,
      );

      // BullMQ must receive an Error to retry.
      throw error;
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
