
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { Job } from 'bullmq';

import {
  ContentStatus,
  SocialConnectionStatus,
} from '../generated/prisma/enums.js';

import { PrismaService } from '../prisma/prisma.service.js';

import {
  PublishingDispatchService,
  PUBLISH_POST_JOB,
} from './publishing-dispatch.service.js';

import {
  PublishingProcessor,
} from './publishing.processor.js';

import {
  SCAN_JOB,
} from './publishing-scheduler.service.js';

describe('PublishingProcessor — Phase 08D', () => {
  const postId =
    '11111111-1111-4111-8111-111111111111';

  const accountId =
    '22222222-2222-4222-8222-222222222222';

  const scheduledAt = new Date(
    '2025-01-01T10:00:00.000Z',
  );

  const prisma = {
    contentPost: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const dispatcher = {
    dispatchDuePosts: vi.fn(),
  };

  const processor = new PublishingProcessor(
    prisma as unknown as PrismaService,
    dispatcher as unknown as PublishingDispatchService,
  );

  function makePost(
    overrides: Record<string, unknown> = {},
  ) {
    return {
      id: postId,
      status: ContentStatus.SCHEDULED,
      scheduledAt,
      attemptCount: 0,
      processingToken: null,
      socialAccountId: accountId,
      socialAccount: {
        status: SocialConnectionStatus.CONNECTED,
      },
      ...overrides,
    };
  }

  function makeJob(
    overrides: Record<string, unknown> = {},
  ): Job {
    return {
      id: 'publish-test',
      name: PUBLISH_POST_JOB,
      data: {
        postId,
        scheduledAt: scheduledAt.toISOString(),
      },
      attemptsMade: 0,
      opts: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
      ...overrides,
    } as Job;
  }

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.contentPost.findUnique
      .mockResolvedValue(makePost());

    prisma.contentPost.updateMany
      .mockResolvedValue({ count: 1 });

    dispatcher.dispatchDuePosts
      .mockResolvedValue(1);
  });

  it('delegates scan jobs to the dispatcher', async () => {
    await processor.process({
      name: SCAN_JOB,
      data: {},
    } as Job);

    expect(
      dispatcher.dispatchDuePosts,
    ).toHaveBeenCalledOnce();

    expect(
      prisma.contentPost.findUnique,
    ).not.toHaveBeenCalled();
  });

  it('claims a post using a UUID ownership token', async () => {
    await processor.process(makeJob());

    const claim =
      prisma.contentPost.updateMany
        .mock.calls[0][0];

    expect(claim.where).toEqual(
      expect.objectContaining({
        id: postId,
        status: ContentStatus.SCHEDULED,
        processingToken: null,
        attemptCount: 0,
      }),
    );

    expect(claim.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.PROCESSING,
        processingToken: expect.any(String),
        processingLeaseUntil: expect.any(Date),
        attemptCount: { increment: 1 },
      }),
    );
  });

  it('uses the same token to finalize a post', async () => {
    await processor.process(makeJob());

    const claim =
      prisma.contentPost.updateMany
        .mock.calls[0][0];

    const completion =
      prisma.contentPost.updateMany
        .mock.calls[1][0];

    expect(
      completion.where.processingToken,
    ).toBe(claim.data.processingToken);

    expect(completion.data.status)
      .toBe(ContentStatus.SIMULATED);

    expect(completion.data.processingToken)
      .toBeNull();

    expect(completion.where.processingLeaseUntil)
      .toEqual({
        gt: expect.any(Date),
      });
  });

  it('does not process an already completed post', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          status: ContentStatus.SIMULATED,
        }),
      );

    await processor.process(makeJob());

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('skips a stale scheduled version', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          scheduledAt: new Date(
            '2025-01-02T10:00:00.000Z',
          ),
        }),
      );

    await processor.process(makeJob());

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('does not continue when another worker wins the claim', async () => {
    prisma.contentPost.updateMany
      .mockResolvedValueOnce({ count: 0 });

    await processor.process(makeJob());

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenCalledTimes(1);
  });

  it('marks unavailable channels FAILED', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          socialAccount: {
            status: SocialConnectionStatus.EXPIRED,
          },
        }),
      );

    await processor.process(makeJob());

    const failure =
      prisma.contentPost.updateMany
        .mock.calls[1][0];

    expect(failure.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.FAILED,
        processingToken: null,
        processingLeaseUntil: null,
      }),
    );
  });

  it('releases ownership after a retryable error', async () => {
    prisma.contentPost.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockRejectedValueOnce(
        new Error('Temporary publishing error'),
      )
      .mockResolvedValueOnce({ count: 1 });

    await expect(
      processor.process(makeJob()),
    ).rejects.toThrow(
      'Temporary publishing error',
    );

    const failure =
      prisma.contentPost.updateMany
        .mock.calls[2][0];

    expect(failure.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.PROCESSING,
        processingToken: null,
        processingLeaseUntil: null,
        nextRetryAt: expect.any(Date),
      }),
    );
  });

  it('allows a retry after ownership was released', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          status: ContentStatus.PROCESSING,
          attemptCount: 1,
          processingToken: null,
        }),
      );

    await processor.process(
      makeJob({ attemptsMade: 1 }),
    );

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenCalledTimes(2);

    expect(
      prisma.contentPost.updateMany
        .mock.calls[0][0].data.attemptCount,
    ).toEqual({ increment: 1 });
  });

  it('does not steal an actively owned retry', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          status: ContentStatus.PROCESSING,
          attemptCount: 1,
          processingToken:
            '33333333-3333-4333-8333-333333333333',
        }),
      );

    await processor.process(
      makeJob({ attemptsMade: 1 }),
    );

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('marks the third failed attempt FAILED', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          status: ContentStatus.PROCESSING,
          attemptCount: 2,
        }),
      );

    prisma.contentPost.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockRejectedValueOnce(
        new Error('Final publishing error'),
      )
      .mockResolvedValueOnce({ count: 1 });

    await expect(
      processor.process(
        makeJob({ attemptsMade: 2 }),
      ),
    ).rejects.toThrow(
      'Final publishing error',
    );

    expect(
      prisma.contentPost.updateMany
        .mock.calls[2][0].data,
    ).toEqual(
      expect.objectContaining({
        status: ContentStatus.FAILED,
        nextRetryAt: null,
        processingToken: null,
      }),
    );
  });

  it('does not exceed the total attempt limit', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          attemptCount: 3,
        }),
      );

    await processor.process(makeJob());

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenCalledTimes(1);

    expect(
      prisma.contentPost.updateMany
        .mock.calls[0][0].data.status,
    ).toBe(ContentStatus.FAILED);
  });

  it('rejects unknown job types', async () => {
    await expect(
      processor.process({
        name: 'unknown-job',
        data: {},
      } as Job),
    ).rejects.toThrow(
      'Unknown publishing job',
    );
  });
});
