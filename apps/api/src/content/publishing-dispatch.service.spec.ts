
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

describe('PublishingDispatchService', () => {
  const postId =
    '11111111-1111-4111-8111-111111111111';

  const scheduledAt = new Date(
    '2026-12-14T10:00:00.000Z',
  );

  const prisma = {
    contentPost: {
      findMany: vi.fn(),
    },
  };

  const queue = {
    add: vi.fn(),
  };

  const service = new PublishingDispatchService(
    prisma as unknown as PrismaService,
    queue as unknown as Queue,
  );

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.contentPost.findMany
      .mockResolvedValue([]);

    queue.add.mockResolvedValue({
      id: 'test-job',
    });
  });

  it('queries due scheduled posts', async () => {
    await service.dispatchDuePosts();

    expect(
      prisma.contentPost.findMany,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: ContentStatus.SCHEDULED,
          scheduledAt: {
            lte: expect.any(Date),
          },
        },
        take: 100,
      }),
    );
  });

  it('enqueues one job for a due post', async () => {
    prisma.contentPost.findMany
      .mockResolvedValue([
        {
          id: postId,
          scheduledAt,
        },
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
          `publish-${postId}-${scheduledAt.getTime()}`,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2_000,
        },
      }),
    );
  });

  it('does not enqueue when no posts are due', async () => {
    const count =
      await service.dispatchDuePosts();

    expect(count).toBe(0);

    expect(queue.add)
      .not.toHaveBeenCalled();
  });

  it('skips records without a scheduled timestamp', async () => {
    prisma.contentPost.findMany
      .mockResolvedValue([
        {
          id: postId,
          scheduledAt: null,
        },
      ]);

    const count =
      await service.dispatchDuePosts();

    expect(count).toBe(0);

    expect(queue.add)
      .not.toHaveBeenCalled();
  });

  it('uses a different job ID when a post is rescheduled', async () => {
    const laterDate = new Date(
      scheduledAt.getTime() + 60_000,
    );

    prisma.contentPost.findMany
      .mockResolvedValueOnce([
        {
          id: postId,
          scheduledAt,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: postId,
          scheduledAt: laterDate,
        },
      ]);

    await service.dispatchDuePosts();
    await service.dispatchDuePosts();

    const firstOptions =
      queue.add.mock.calls[0][2];

    const secondOptions =
      queue.add.mock.calls[1][2];

    expect(firstOptions.jobId)
      .not.toBe(secondOptions.jobId);
  });

  it('propagates queue errors to the caller', async () => {
    prisma.contentPost.findMany
      .mockResolvedValue([
        {
          id: postId,
          scheduledAt,
        },
      ]);

    queue.add.mockRejectedValue(
      new Error('Queue unavailable'),
    );

    await expect(
      service.dispatchDuePosts(),
    ).rejects.toThrow(
      'Queue unavailable',
    );
  });
});
