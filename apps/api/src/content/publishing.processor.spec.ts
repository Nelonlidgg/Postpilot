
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

import { PublishingProcessor } from './publishing.processor.js';

import {
  SCAN_JOB,
} from './publishing-scheduler.service.js';

describe('PublishingProcessor', () => {
  const postId =
    '11111111-1111-4111-8111-111111111111';

  const accountId =
    '22222222-2222-4222-8222-222222222222';

  // Mock Prisma: no real database connection.
  const prisma = {
    contentPost: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const processor = new PublishingProcessor(
    prisma as unknown as PrismaService,
  );

  // Mock BullMQ job: no Redis required.
  const scanJob = {
    id: 'test-scan-job',
    name: SCAN_JOB,
    data: {},
  } as Job;

  function makePost(
    overrides: Record<string, unknown> = {},
  ) {
    return {
      id: postId,
      title: 'Phase 07 test content',
      scheduledAt: new Date(
        Date.now() - 60_000,
      ),
      socialAccountId: accountId,
      socialAccount: {
        provider: 'YOUTUBE',
        status:
          SocialConnectionStatus.CONNECTED,
      },
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.contentPost.findMany
      .mockResolvedValue([]);

    prisma.contentPost.updateMany
      .mockResolvedValue({
        count: 1,
      });
  });

  // -------------------------------------------
  // TEST 1: Successful mock publishing
  // -------------------------------------------

  it(
    'simulates a due post with a connected account',
    async () => {
      prisma.contentPost.findMany
        .mockResolvedValue([
          makePost(),
        ]);

      await processor.process(scanJob);

      expect(
        prisma.contentPost.updateMany,
      ).toHaveBeenCalledTimes(1);

      expect(
        prisma.contentPost.updateMany,
      ).toHaveBeenCalledWith({
        where: {
          id: postId,
          status: ContentStatus.SCHEDULED,
          scheduledAt: {
            lte: expect.any(Date),
          },
          socialAccountId: accountId,
        },
        data: {
          status: ContentStatus.SIMULATED,
          processedAt: expect.any(Date),
          lastPublishError: null,
        },
      });
    },
  );

  // -------------------------------------------
  // TEST 2: Future posts are excluded
  // -------------------------------------------

  it(
    'queries only posts whose scheduled time is due',
    async () => {
      await processor.process(scanJob);

      expect(
        prisma.contentPost.findMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status:
              ContentStatus.SCHEDULED,
            scheduledAt: {
              lte: expect.any(Date),
            },
          },
        }),
      );

      expect(
        prisma.contentPost.updateMany,
      ).not.toHaveBeenCalled();
    },
  );

  // -------------------------------------------
  // TEST 3: Disconnected account
  // -------------------------------------------

  it(
    'marks due content as FAILED when the account is unavailable',
    async () => {
      prisma.contentPost.findMany
        .mockResolvedValue([
          makePost({
            socialAccount: {
              provider: 'YOUTUBE',
              status:
                SocialConnectionStatus.EXPIRED,
            },
          }),
        ]);

      await processor.process(scanJob);

      expect(
        prisma.contentPost.updateMany,
      ).toHaveBeenCalledWith({
        where: {
          id: postId,
          status: ContentStatus.SCHEDULED,
          scheduledAt: {
            lte: expect.any(Date),
          },
        },
        data: {
          status: ContentStatus.FAILED,
          lastPublishError:
            'The connected social account is unavailable.',
        },
      });
    },
  );

  // -------------------------------------------
  // TEST 4: Missing social account
  // -------------------------------------------

  it(
    'marks due content as FAILED when no account is assigned',
    async () => {
      prisma.contentPost.findMany
        .mockResolvedValue([
          makePost({
            socialAccountId: null,
            socialAccount: null,
          }),
        ]);

      await processor.process(scanJob);

      expect(
        prisma.contentPost.updateMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ContentStatus.FAILED,
          }),
        }),
      );
    },
  );

  // -------------------------------------------
  // TEST 5: Already processed posts
  // -------------------------------------------

  it(
    'does not query SIMULATED posts for reprocessing',
    async () => {
      await processor.process(scanJob);

      expect(
        prisma.contentPost.findMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status:
              ContentStatus.SCHEDULED,
          }),
        }),
      );

      expect(
        prisma.contentPost.updateMany,
      ).not.toHaveBeenCalled();
    },
  );

  // -------------------------------------------
  // TEST 6: Unknown jobs
  // -------------------------------------------

  it(
    'rejects unknown queue jobs',
    async () => {
      const unknownJob = {
        id: 'unknown-job',
        name: 'unknown-job-type',
        data: {},
      } as Job;

      await expect(
        processor.process(unknownJob),
      ).rejects.toThrow(
        'Unknown publishing job: unknown-job-type',
      );

      expect(
        prisma.contentPost.findMany,
      ).not.toHaveBeenCalled();
    },
  );

  // -------------------------------------------
  // TEST 7: Conditional update safety
  // -------------------------------------------

  it(
    'handles a post that was changed before processing',
    async () => {
      prisma.contentPost.findMany
        .mockResolvedValue([
          makePost(),
        ]);

      // Zero rows updated: another operation
      // may have already changed the post.
      prisma.contentPost.updateMany
        .mockResolvedValue({
          count: 0,
        });

      await expect(
        processor.process(scanJob),
      ).resolves.toBeUndefined();

      expect(
        prisma.contentPost.updateMany,
      ).toHaveBeenCalledTimes(1);
    },
  );
});
