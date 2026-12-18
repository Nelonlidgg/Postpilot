
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import {
  ContentStatus,
  SocialConnectionStatus,
  WorkspaceRole,
} from '../generated/prisma/enums.js';

import { PrismaService } from '../prisma/prisma.service.js';
import { ContentService } from './content.service.js';

describe('ContentService — Phase 08F', () => {
  const workspaceId =
    '11111111-1111-4111-8111-111111111111';

  const userId =
    '22222222-2222-4222-8222-222222222222';

  const postId =
    '33333333-3333-4333-8333-333333333333';

  const accountId =
    '44444444-4444-4444-8444-444444444444';

  // Mock Prisma.
  // No real database connection is required.
  const prisma = {
    workspaceMember: {
      findUnique: vi.fn(),
    },

    socialAccount: {
      findFirst: vi.fn(),
    },

    contentPost: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  const service = new ContentService(
    prisma as unknown as PrismaService,
  );

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        workspaceId,
        userId,
        role: WorkspaceRole.OWNER,
      });
  });

  // -------------------------------------------
  // TEST 1 — WORKSPACE ACCESS
  // -------------------------------------------

  it('rejects users outside the workspace', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue(null);

    await expect(
      service.list(workspaceId, userId),
    ).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  // -------------------------------------------
  // TEST 2 — VIEWER PERMISSIONS
  // -------------------------------------------

  it('prevents Viewers from creating content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        workspaceId,
        userId,
        role: WorkspaceRole.VIEWER,
      });

    await expect(
      service.create(
        workspaceId,
        userId,
        {
          title: 'Product update',
          body: 'New release',
        },
      ),
    ).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(
      prisma.contentPost.create,
    ).not.toHaveBeenCalled();
  });

  // -------------------------------------------
  // TEST 3 — CREATE DRAFT
  // -------------------------------------------

  it('creates a draft for an Owner', async () => {
    prisma.contentPost.create
      .mockResolvedValue({
        id: postId,
        status: ContentStatus.DRAFT,
      });

    const result = await service.create(
      workspaceId,
      userId,
      {
        title: 'Product launch',
        body: 'Launching next week',
      },
    );

    expect(result.status).toBe(
      ContentStatus.DRAFT,
    );

    expect(
      prisma.contentPost.create,
    ).toHaveBeenCalledWith({
      data: expect.objectContaining({
        workspaceId,
        authorId: userId,
        status: ContentStatus.DRAFT,
      }),
    });
  });

  // -------------------------------------------
  // TEST 4 — SCHEDULING VALIDATION
  // -------------------------------------------

  it('rejects scheduling without a channel', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        id: postId,
        workspaceId,
        status: ContentStatus.DRAFT,
        socialAccountId: null,
      });

    await expect(
      service.schedule(
        workspaceId,
        postId,
        userId,
        new Date(
          Date.now() + 3_600_000,
        ).toISOString(),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  // -------------------------------------------
  // TEST 5 — SUCCESSFUL SCHEDULING
  // -------------------------------------------

  it('schedules a draft with a connected channel', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        id: postId,
        workspaceId,
        status: ContentStatus.DRAFT,
        socialAccountId: accountId,
      });

    prisma.socialAccount.findFirst
      .mockResolvedValue({
        id: accountId,
        workspaceId,
        status:
          SocialConnectionStatus.CONNECTED,
      });

    prisma.contentPost.update
      .mockResolvedValue({
        id: postId,
        status: ContentStatus.SCHEDULED,
      });

    const result = await service.schedule(
      workspaceId,
      postId,
      userId,
      new Date(
        Date.now() + 3_600_000,
      ).toISOString(),
    );

    expect(result.status).toBe(
      ContentStatus.SCHEDULED,
    );

    expect(
      prisma.contentPost.update,
    ).toHaveBeenCalledWith({
      where: {
        id: postId,
      },

      data: expect.objectContaining({
        status: ContentStatus.SCHEDULED,
        attemptCount: 0,
        processingToken: null,
        nextRetryAt: null,
      }),
    });
  });

  // -------------------------------------------
  // TEST 6 — INTERNAL FIELD PROTECTION
  // -------------------------------------------

  it('excludes internal ownership fields from content list queries', async () => {
    prisma.contentPost.findMany
      .mockResolvedValue([]);

    await service.list(
      workspaceId,
      userId,
    );

    const query =
      prisma.contentPost.findMany
        .mock.calls[0][0];

    expect(query.where).toEqual({
      workspaceId,
    });

    expect(query.select).toBeDefined();

    expect(
      query.select.attemptCount,
    ).toBe(true);

    expect(
      query.select.lastPublishError,
    ).toBe(true);

    expect(
      query.select.processingToken,
    ).toBeUndefined();

    expect(
      query.select.processingLeaseUntil,
    ).toBeUndefined();
  });

  // -------------------------------------------
  // TEST 7 — DELETE PERMISSIONS
  // -------------------------------------------

  it('prevents Viewers from deleting content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        workspaceId,
        userId,
        role: WorkspaceRole.VIEWER,
      });

    await expect(
      service.remove(
        workspaceId,
        postId,
        userId,
      ),
    ).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(
      prisma.contentPost.deleteMany,
    ).not.toHaveBeenCalled();
  });

  // -------------------------------------------
  // TEST 8 — PROCESSING PROTECTION
  // -------------------------------------------

  it('rejects deleting PROCESSING content', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        id: postId,
        workspaceId,
        status: ContentStatus.PROCESSING,
      });

    await expect(
      service.remove(
        workspaceId,
        postId,
        userId,
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(
      prisma.contentPost.deleteMany,
    ).not.toHaveBeenCalled();
  });

  // -------------------------------------------
  // TEST 9 — CONDITIONAL DRAFT DELETION
  // -------------------------------------------

  it('conditionally deletes drafts', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        id: postId,
        workspaceId,
        status: ContentStatus.DRAFT,
      });

    prisma.contentPost.deleteMany
      .mockResolvedValue({
        count: 1,
      });

    const result = await service.remove(
      workspaceId,
      postId,
      userId,
    );

    expect(result.message).toBe(
      'Content deleted',
    );

    expect(
      prisma.contentPost.deleteMany,
    ).toHaveBeenCalledWith({
      where: {
        id: postId,
        workspaceId,
        status: {
          in: [
            ContentStatus.DRAFT,
            ContentStatus.FAILED,
          ],
        },
      },
    });
  });

  // -------------------------------------------
  // TEST 10 — CONCURRENT STATUS CHANGE
  // -------------------------------------------

  it('rejects deletion after a competing status change', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        id: postId,
        workspaceId,
        status: ContentStatus.DRAFT,
      });

    prisma.contentPost.deleteMany
      .mockResolvedValue({
        count: 0,
      });

    await expect(
      service.remove(
        workspaceId,
        postId,
        userId,
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
