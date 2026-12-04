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

describe('ContentService', () => {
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
      delete: vi.fn(),
    },
  };

  const service = new ContentService(
    prisma as unknown as PrismaService,
  );

  beforeEach(() => {
    vi.resetAllMocks();

    prisma.workspaceMember.findUnique.mockResolvedValue({
      workspaceId,
      userId,
      role: WorkspaceRole.OWNER,
    });
  });

  it('rejects users outside the workspace', async () => {
    prisma.workspaceMember.findUnique.mockResolvedValue(
      null,
    );

    await expect(
      service.list(workspaceId, userId),
    ).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('prevents Viewers from creating content', async () => {
    prisma.workspaceMember.findUnique.mockResolvedValue({
      workspaceId,
      userId,
      role: WorkspaceRole.VIEWER,
    });

    await expect(
      service.create(workspaceId, userId, {
        title: 'Product update',
        body: 'New release',
      }),
    ).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(
      prisma.contentPost.create,
    ).not.toHaveBeenCalled();
  });

  it('creates a draft for an Owner', async () => {
    prisma.contentPost.create.mockResolvedValue({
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

  it('rejects scheduling without a channel', async () => {
    prisma.contentPost.findFirst.mockResolvedValue({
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
          Date.now() + 3600000,
        ).toISOString(),
      ),
    ).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('schedules a draft with a connected channel', async () => {
    prisma.contentPost.findFirst.mockResolvedValue({
      id: postId,
      workspaceId,
      status: ContentStatus.DRAFT,
      socialAccountId: accountId,
    });

    prisma.socialAccount.findFirst.mockResolvedValue({
      id: accountId,
      workspaceId,
      status: SocialConnectionStatus.CONNECTED,
    });

    prisma.contentPost.update.mockResolvedValue({
      id: postId,
      status: ContentStatus.SCHEDULED,
    });

    const result = await service.schedule(
      workspaceId,
      postId,
      userId,
      new Date(
        Date.now() + 3600000,
      ).toISOString(),
    );

    expect(result.status).toBe(
      ContentStatus.SCHEDULED,
    );
  });
});
