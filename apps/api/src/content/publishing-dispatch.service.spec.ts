
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { Queue } from 'bullmq';

import { ContentStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

import {
  PUBLISH_POST_JOB,
  PublishingDispatchService,
} from './publishing-dispatch.service.js';

describe('PublishingDispatchService — Phase 08D', () => {
  const postId =
    '11111111-1111-4111-8111-111111111111';

  const scheduledAt = new Date(
    '2025-01-01T10:00:00.000Z',
  );

  const lastAttemptAt = new Date(
    '2025-01-01T10:01:00.000Z',
  );

  const expiredLease = new Date(
    '2025-01-01T10:02:00.000Z',
  );

  const prisma = {
    contentPost: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const queue = {
    add: vi.fn(),
  };

  const service = new PublishingDispatchService(
    prisma as unknown as PrismaService,
    queue as unknown as Queue,
  );

  function duePost(attemptCount = 0) {
    return {
      id: postId,
      scheduledAt,
      attemptCount,
    };
  }

  function stalePost(
    overrides: Record<string, unknown> = {},
  ) {
    return {
      id: postId,
      attemptCount: 1,
      processingToken:
        '33333333-3333-4333-8333-333333333333',
      processingLeaseUntil: expiredLease,
      nextRetryAt: null,
      lastAttemptAt,
      lastPublishError: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.contentPost.findMany
      .mockResolvedValue([]);

    prisma.contentPost.updateMany
      .mockResolvedValue({ count: 1 });

    queue.add.mockResolvedValue({
      id: 'queued-job',
    });
  });

  it('does not enqueue posts when none are due', async () => {
    const count =
      await service.dispatchDuePosts();

    expect(count).toBe(0);

    expect(queue.add)
      .not.toHaveBeenCalled();
  });

  it('queries only eligible scheduled content', async () => {
    await service.dispatchDuePosts();

    // First query checks abandoned jobs.
    // Second query checks due scheduled posts.
    const dueQuery =
      prisma.contentPost.findMany
        .mock.calls[1][0];

    expect(dueQuery.where).toEqual({
      status: ContentStatus.SCHEDULED,
      scheduledAt: {
        lte: expect.any(Date),
      },
    });
  });

  it('enqueues a due post with a versioned ID', async () => {
    prisma.contentPost.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        duePost(0),
      ]);

    const count =
      await service.dispatchDuePosts();

    expect(count).toBe(1);

    expect(queue.add).toHaveBeenCalledWith(
      PUBLISH_POST_JOB,
      {
        postId,
        scheduledAt:
          scheduledAt.toISOString(),
      },
      expect.objectContaining({
        jobId:
          `publish-${postId}-${scheduledAt.getTime()}-0`,
        attempts: 3,
      }),
    );
  });

  it('uses a new job ID after recovery', async () => {
    prisma.contentPost.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        duePost(1),
      ]);

    await service.dispatchDuePosts();

    const options =
      queue.add.mock.calls[0][2];

    expect(options.jobId).toBe(
      `publish-${postId}-${scheduledAt.getTime()}-1`,
    );
  });

  it('recovers expired ownership safely', async () => {
    const now = new Date(
      '2025-01-01T10:10:00.000Z',
    );

    prisma.contentPost.findMany
      .mockResolvedValueOnce([
        stalePost(),
      ]);

    const recovered =
      await service.recoverStalePosts(now);

    expect(recovered).toBe(1);

    const update =
      prisma.contentPost.updateMany
        .mock.calls[0][0];

    expect(update.where).toEqual(
      expect.objectContaining({
        id: postId,
        status: ContentStatus.PROCESSING,
        processingToken:
          '33333333-3333-4333-8333-333333333333',
      }),
    );

    expect(update.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.SCHEDULED,
        processingToken: null,
        processingLeaseUntil: null,
      }),
    );
  });

  it('marks exhausted abandoned posts FAILED', async () => {
    prisma.contentPost.findMany
      .mockResolvedValueOnce([
        stalePost({
          attemptCount: 3,
        }),
      ]);

    const recovered =
      await service.recoverStalePosts(
        new Date(
          '2025-01-01T10:10:00.000Z',
        ),
      );

    expect(recovered).toBe(0);

    expect(
      prisma.contentPost.updateMany
        .mock.calls[0][0].data,
    ).toEqual(
      expect.objectContaining({
        status: ContentStatus.FAILED,
        processingToken: null,
        nextRetryAt: null,
      }),
    );
  });

  it('does not count a lost recovery race', async () => {
    prisma.contentPost.findMany
      .mockResolvedValueOnce([
        stalePost(),
      ]);

    prisma.contentPost.updateMany
      .mockResolvedValueOnce({
        count: 0,
      });

    const recovered =
      await service.recoverStalePosts(
        new Date(
          '2025-01-01T10:10:00.000Z',
        ),
      );

    expect(recovered).toBe(0);
  });

  it('propagates queue errors', async () => {
    prisma.contentPost.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        duePost(),
      ]);

    queue.add.mockRejectedValue(
      new Error('Redis unavailable'),
    );

    await expect(
      service.dispatchDuePosts(),
    ).rejects.toThrow(
      'Redis unavailable',
    );
  });
});
