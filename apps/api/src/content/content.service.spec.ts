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

describe('ContentService — Phase 10', () => {
  const workspaceId =
    '11111111-1111-4111-8111-111111111111';

  const userId =
    '22222222-2222-4222-8222-222222222222';

  const postId =
    '33333333-3333-4333-8333-333333333333';

  const accountId =
    '44444444-4444-4444-8444-444444444444';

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

  const draft = {
    id: postId,
    workspaceId,
    status: ContentStatus.DRAFT,
    socialAccountId: accountId,
  };

  const connectedAccount = {
    id: accountId,
    status: SocialConnectionStatus.CONNECTED,
  };

  const futureDate = () =>
    new Date(
      Date.now() + 3_600_000,
    ).toISOString();

  const staleRecordError = () =>
    Object.assign(
      new Error('Record not found'),
      { code: 'P2025' },
    );

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        role: WorkspaceRole.OWNER,
      });

    prisma.contentPost.findFirst
      .mockResolvedValue(draft);

    prisma.socialAccount.findFirst
      .mockResolvedValue(connectedAccount);

    prisma.contentPost.update
      .mockResolvedValue({
        id: postId,
        status: ContentStatus.SCHEDULED,
      });

    prisma.contentPost.deleteMany
      .mockResolvedValue({
        count: 1,
      });
  });

  it('rejects users outside the workspace', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue(null);

    await expect(
      service.list(workspaceId, userId),
    ).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(
      prisma.contentPost.findMany,
    ).not.toHaveBeenCalled();
  });

  it('allows Viewers to list content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        role: WorkspaceRole.VIEWER,
      });

    prisma.contentPost.findMany
      .mockResolvedValue([]);

    await expect(
      service.list(workspaceId, userId),
    ).resolves.toEqual([]);
  });

  it('prevents Viewers from creating content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        role: WorkspaceRole.VIEWER,
      });

    await expect(
      service.create(
        workspaceId,
        userId,
        {
          title: 'Launch',
          body: 'Product launch',
        },
      ),
    ).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(
      prisma.contentPost.create,
    ).not.toHaveBeenCalled();
  });

  it('prevents Viewers from scheduling content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
        role: WorkspaceRole.VIEWER,
      });

    await expect(
      service.schedule(
        workspaceId,
        postId,
        userId,
        futureDate(),
      ),
    ).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(
      prisma.contentPost.update,
    ).not.toHaveBeenCalled();
  });

  it('prevents Viewers from deleting content', async () => {
    prisma.workspaceMember.findUnique
      .mockResolvedValue({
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
  });

  it('does not expose internal fields in list queries', async () => {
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

    expect(
      query.select.processingToken,
    ).toBeUndefined();

    expect(
      query.select.processingLeaseUntil,
    ).toBeUndefined();

    expect(
      query.select.attemptCount,
    ).toBe(true);
  });

  it('creates drafts with public response fields only', async () => {
    prisma.contentPost.create
      .mockResolvedValue({
        id: postId,
        status: ContentStatus.DRAFT,
      });

    await service.create(
      workspaceId,
      userId,
      {
        title: ' New launch ',
        body: ' Details ',
      },
    );

    expect(
      prisma.contentPost.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workspaceId,
          authorId: userId,
          title: 'New launch',
          body: 'Details',
          status: ContentStatus.DRAFT,
        }),
      }),
    );

    const options =
      prisma.contentPost.create
        .mock.calls[0][0];

    expect(
      options.select.processingToken,
    ).toBeUndefined();
  });

  it('rejects editing a scheduled post', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
        status: ContentStatus.SCHEDULED,
      });

    await expect(
      service.update(
        workspaceId,
        postId,
        userId,
        { title: 'Changed' },
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('updates drafts with atomic status conditions', async () => {
    await service.update(
      workspaceId,
      postId,
      userId,
      { title: 'Changed title' },
    );

    const options =
      prisma.contentPost.update
        .mock.calls[0][0];

    expect(options.where).toEqual({
      id: postId,
      workspaceId,
      status: ContentStatus.DRAFT,
    });

    expect(options.data.title).toBe(
      'Changed title',
    );

    expect(
      options.select.processingToken,
    ).toBeUndefined();
  });

  it('rejects concurrent changes during editing', async () => {
    prisma.contentPost.update
      .mockRejectedValue(
        staleRecordError(),
      );

    await expect(
      service.update(
        workspaceId,
        postId,
        userId,
        { title: 'Changed title' },
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects scheduling without an account', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
        socialAccountId: null,
      });

    await expect(
      service.schedule(
        workspaceId,
        postId,
        userId,
        futureDate(),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a disconnected social account', async () => {
    prisma.socialAccount.findFirst
      .mockResolvedValue({
        ...connectedAccount,
        status: SocialConnectionStatus.REVOKED,
      });

    await expect(
      service.schedule(
        workspaceId,
        postId,
        userId,
        futureDate(),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('schedules a draft conditionally', async () => {
    await service.schedule(
      workspaceId,
      postId,
      userId,
      futureDate(),
    );

    const options =
      prisma.contentPost.update
        .mock.calls[0][0];

    expect(options.where).toEqual({
      id: postId,
      workspaceId,
      status: ContentStatus.DRAFT,
      socialAccountId: accountId,
    });

    expect(options.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.SCHEDULED,
        attemptCount: 0,
        processingToken: null,
        nextRetryAt: null,
      }),
    );

    expect(
      options.select.processingLeaseUntil,
    ).toBeUndefined();
  });

  it('rejects concurrent changes during scheduling', async () => {
    prisma.contentPost.update
      .mockRejectedValue(
        staleRecordError(),
      );

    await expect(
      service.schedule(
        workspaceId,
        postId,
        userId,
        futureDate(),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects unscheduling a processing post', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
        status: ContentStatus.PROCESSING,
      });

    await expect(
      service.unschedule(
        workspaceId,
        postId,
        userId,
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('conditionally returns scheduled posts to drafts', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
        status: ContentStatus.SCHEDULED,
      });

    await service.unschedule(
      workspaceId,
      postId,
      userId,
    );

    const options =
      prisma.contentPost.update
        .mock.calls[0][0];

    expect(options.where).toEqual({
      id: postId,
      workspaceId,
      status: ContentStatus.SCHEDULED,
    });

    expect(options.data).toEqual(
      expect.objectContaining({
        status: ContentStatus.DRAFT,
        scheduledAt: null,
        processingToken: null,
      }),
    );
  });

  it('rejects concurrent changes during unscheduling', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
        status: ContentStatus.SCHEDULED,
      });

    prisma.contentPost.update
      .mockRejectedValue(
        staleRecordError(),
      );

    await expect(
      service.unschedule(
        workspaceId,
        postId,
        userId,
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('prevents deleting processing posts', async () => {
    prisma.contentPost.findFirst
      .mockResolvedValue({
        ...draft,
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
  });

  it('deletes drafts conditionally', async () => {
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

  it('rejects concurrent changes during deletion', async () => {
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
