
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

describe('PublishingProcessor — Phase 08', () => {
  const postId =
    '11111111-1111-4111-8111-111111111111';

  const accountId =
    '22222222-2222-4222-8222-222222222222';

  const scheduledAt =
    new Date('2025-01-01T10:00:00.000Z');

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

  const scanJob = {
    name: SCAN_JOB,
    data: {},
  } as Job;

  const publishJob = {
    name: PUBLISH_POST_JOB,
    data: {
      postId,
      scheduledAt: scheduledAt.toISOString(),
    },
  } as Job;

  function makePost(
    overrides: Record<string, unknown> = {},
  ) {
    return {
      id: postId,
      status: ContentStatus.SCHEDULED,
      scheduledAt,
      socialAccountId: accountId,
      socialAccount: {
        status: SocialConnectionStatus.CONNECTED,
      },
      ...overrides,
    };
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
    await processor.process(scanJob);

    expect(
      dispatcher.dispatchDuePosts,
    ).toHaveBeenCalledOnce();

    expect(
      prisma.contentPost.findUnique,
    ).not.toHaveBeenCalled();
  });

  it('claims and simulates a due post', async () => {
    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenCalledTimes(2);

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          id: postId,
          status: ContentStatus.SCHEDULED,
        }),
        data: expect.objectContaining({
          status: ContentStatus.PROCESSING,
          attemptCount: {
            increment: 1,
          },
        }),
      }),
    );

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          status: ContentStatus.SIMULATED,
          processedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('marks a disconnected account as failed', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          socialAccount: {
            status: SocialConnectionStatus.EXPIRED,
          },
        }),
      );

    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          status: ContentStatus.FAILED,
        }),
      }),
    );
  });

  it('skips deleted posts', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(null);

    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('skips rescheduled posts', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          scheduledAt:
            new Date('2025-01-02T10:00:00.000Z'),
        }),
      );

    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('skips already simulated posts', async () => {
    prisma.contentPost.findUnique
      .mockResolvedValue(
        makePost({
          status: ContentStatus.SIMULATED,
        }),
      );

    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).not.toHaveBeenCalled();
  });

  it('does not publish when the claim loses a race', async () => {
    prisma.contentPost.updateMany
      .mockResolvedValueOnce({ count: 0 });

    await processor.process(publishJob);

    expect(
      prisma.contentPost.updateMany,
    ).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown jobs', async () => {
    await expect(
      processor.process({
        name: 'unsupported-job',
        data: {},
      } as Job),
    ).rejects.toThrow(
      'Unknown publishing job',
    );
  });

  it('rejects invalid publishing timestamps', async () => {
    await expect(
      processor.process({
        name: PUBLISH_POST_JOB,
        data: {
          postId,
          scheduledAt: 'not-a-date',
        },
      } as Job),
    ).rejects.toThrow(
      'Invalid publishing job data',
    );
  });
});
