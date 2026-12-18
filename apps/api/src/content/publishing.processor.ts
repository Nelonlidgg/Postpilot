
import { randomUUID } from 'node:crypto';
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

export const MAX_PUBLISH_ATTEMPTS = 3;
export const PROCESSING_LEASE_MS = 120_000;

@Processor(CONTENT_QUEUE, { concurrency: 1 })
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
    const data = job.data;

    if (
      !data ||
      typeof data.postId !== 'string' ||
      typeof data.scheduledAt !== 'string'
    ) {
      throw new Error('Invalid publishing job data');
    }

    const scheduledAt = new Date(data.scheduledAt);

    if (
      !data.postId ||
      Number.isNaN(scheduledAt.getTime())
    ) {
      throw new Error('Invalid publishing job data');
    }

    const post =
      await this.prisma.contentPost.findUnique({
        where: { id: data.postId },
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          attemptCount: true,
          processingToken: true,
          socialAccountId: true,
          socialAccount: {
            select: { status: true },
          },
        },
      });

    // Ignore deleted posts, older schedules,
    // and posts that are already complete.
    if (
      !post ||
      !post.scheduledAt ||
      post.scheduledAt.getTime() !==
        scheduledAt.getTime()
    ) {
      return;
    }

    const isFirstAttempt =
      post.status === ContentStatus.SCHEDULED;

    const isRetry =
      post.status === ContentStatus.PROCESSING &&
      post.processingToken === null &&
      job.attemptsMade > 0;

    if (!isFirstAttempt && !isRetry) {
      return;
    }

    if (post.scheduledAt > new Date()) {
      return;
    }

    // Enforce the total limit in PostgreSQL,
    // including attempts before crash recovery.
    if (post.attemptCount >= MAX_PUBLISH_ATTEMPTS) {
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: post.status,
          scheduledAt: post.scheduledAt,
          processingToken: null,
        },
        data: {
          status: ContentStatus.FAILED,
          nextRetryAt: null,
          processingStartedAt: null,
          processingLeaseUntil: null,
          lastPublishError:
            'Maximum publishing attempts reached.',
        },
      });
      return;
    }

    const now = new Date();
    const token = randomUUID();

    const leaseUntil = new Date(
      now.getTime() + PROCESSING_LEASE_MS,
    );

    // Atomic ownership claim. A competing worker
    // cannot claim the same post simultaneously.
    const claim =
      await this.prisma.contentPost.updateMany({
        where: {
          id: post.id,
          status: isFirstAttempt
            ? ContentStatus.SCHEDULED
            : ContentStatus.PROCESSING,
          scheduledAt: post.scheduledAt,
          processingToken: null,
          attemptCount: post.attemptCount,
        },
        data: {
          status: ContentStatus.PROCESSING,
          processingToken: token,
          processingLeaseUntil: leaseUntil,
          processingStartedAt: now,
          lastAttemptAt: now,
          attemptCount: { increment: 1 },
          nextRetryAt: null,
          lastPublishError: null,
        },
      });

    if (claim.count === 0) {
      return;
    }

    const currentAttempt = post.attemptCount + 1;

    const ownedWhere = {
      id: post.id,
      status: ContentStatus.PROCESSING,
      scheduledAt: post.scheduledAt,
      processingToken: token,
    };

    // A disconnected account is a permanent failure.
    if (
      !post.socialAccountId ||
      post.socialAccount?.status !==
        SocialConnectionStatus.CONNECTED
    ) {
      await this.prisma.contentPost.updateMany({
        where: ownedWhere,
        data: {
          status: ContentStatus.FAILED,
          processingToken: null,
          processingLeaseUntil: null,
          processingStartedAt: null,
          nextRetryAt: null,
          lastPublishError:
            'The connected social account is unavailable.',
        },
      });

      this.logger.warn(
        `Content ${post.id}: channel unavailable`,
      );

      return;
    }

    try {
      // MOCK PUBLISHING ONLY.
      // No real YouTube upload or token usage.
      //
      // The ownership token prevents an older
      // attempt from overwriting a newer attempt.
      const result =
        await this.prisma.contentPost.updateMany({
          where: {
            ...ownedWhere,
            processingLeaseUntil: {
              gt: new Date(),
            },
          },
          data: {
            status: ContentStatus.SIMULATED,
            processedAt: new Date(),
            processingToken: null,
            processingLeaseUntil: null,
            processingStartedAt: null,
            nextRetryAt: null,
            lastPublishError: null,
          },
        });

      if (result.count === 0) {
        // The lease may have expired or ownership
        // may have transferred. Do not claim success.
        throw new Error(
          'Processing ownership expired or changed',
        );
      }

      this.logger.log(
        `Mock publication completed for content ${post.id}`,
      );
    } catch (cause: unknown) {
      const error =
        cause instanceof Error
          ? cause
          : new Error(String(cause));

      const exhausted =
        currentAttempt >= MAX_PUBLISH_ATTEMPTS ||
        job.attemptsMade + 1 >=
          (job.opts.attempts ?? 1);

      const backoff = job.opts.backoff;

      const baseDelay =
        backoff &&
        typeof backoff !== 'number' &&
        backoff.type === 'exponential'
          ? backoff.delay ?? 0
          : typeof backoff === 'number'
            ? backoff
            : 0;

      const retryDelay =
        baseDelay *
        Math.pow(2, job.attemptsMade);

      // Release ownership on an ordinary error.
      // A crashed worker cannot execute this block:
      // the recovery scanner handles that separately.
      await this.prisma.contentPost.updateMany({
        where: ownedWhere,
        data: {
          status: exhausted
            ? ContentStatus.FAILED
            : ContentStatus.PROCESSING,
          processingToken: null,
          processingLeaseUntil: null,
          processingStartedAt: null,
          nextRetryAt: exhausted
            ? null
            : new Date(Date.now() + retryDelay),
          lastPublishError: error.message,
        },
      });

      this.logger.warn(
        `Content ${post.id} attempt ${currentAttempt}/${MAX_PUBLISH_ATTEMPTS} failed: ${error.message}`,
      );

      // BullMQ uses the thrown error to schedule
      // its automatic retry.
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
