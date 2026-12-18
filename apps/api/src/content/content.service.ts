
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ContentStatus,
  SocialConnectionStatus,
  WorkspaceRole,
} from '../generated/prisma/enums.js';

import { PrismaService } from '../prisma/prisma.service.js';

import { CreateContentDto } from './dto/create-content.dto.js';
import { UpdateContentDto } from './dto/update-content.dto.js';

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // -------------------------------------------
  // WORKSPACE ACCESS CONTROL
  // -------------------------------------------

  private async requireMember(
    workspaceId: string,
    userId: string,
    write = false,
  ) {
    const membership =
      await this.prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId,
          },
        },
      });

    if (!membership) {
      throw new NotFoundException(
        'Workspace not found',
      );
    }

    if (
      write &&
      membership.role !== WorkspaceRole.OWNER &&
      membership.role !== WorkspaceRole.EDITOR
    ) {
      throw new ForbiddenException(
        'Owner or Editor access required',
      );
    }

    return membership;
  }

  // -------------------------------------------
  // SOCIAL ACCOUNT VALIDATION
  // -------------------------------------------

  private async requireChannel(
    workspaceId: string,
    accountId: string,
  ) {
    const account =
      await this.prisma.socialAccount.findFirst({
        where: {
          id: accountId,
          workspaceId,
        },
      });

    if (!account) {
      throw new BadRequestException(
        'Social account does not belong to this workspace',
      );
    }

    if (
      account.status !==
      SocialConnectionStatus.CONNECTED
    ) {
      throw new BadRequestException(
        'Social account must be connected',
      );
    }

    return account;
  }

  // -------------------------------------------
  // FIND CONTENT
  // -------------------------------------------

  private async findPost(
    workspaceId: string,
    postId: string,
  ) {
    const post =
      await this.prisma.contentPost.findFirst({
        where: {
          id: postId,
          workspaceId,
        },
      });

    if (!post) {
      throw new NotFoundException(
        'Content not found',
      );
    }

    return post;
  }

  // -------------------------------------------
  // LIST CONTENT
  // -------------------------------------------

  async list(
    workspaceId: string,
    userId: string,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
    );

    return this.prisma.contentPost.findMany({
      where: {
        workspaceId,
      },
      include: {
        socialAccount: {
          select: {
            id: true,
            provider: true,
            displayName: true,
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // -------------------------------------------
  // CREATE CONTENT
  // -------------------------------------------

  async create(
    workspaceId: string,
    userId: string,
    dto: CreateContentDto,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
      true,
    );

    const title = dto.title.trim();
    const body = dto.body.trim();

    if (!title || !body) {
      throw new BadRequestException(
        'Title and content cannot be blank',
      );
    }

    if (dto.socialAccountId) {
      await this.requireChannel(
        workspaceId,
        dto.socialAccountId,
      );
    }

    return this.prisma.contentPost.create({
      data: {
        workspaceId,
        authorId: userId,
        title,
        body,
        socialAccountId:
          dto.socialAccountId ?? null,
        status: ContentStatus.DRAFT,
      },
    });
  }

  // -------------------------------------------
  // UPDATE DRAFT CONTENT
  // -------------------------------------------

  async update(
    workspaceId: string,
    postId: string,
    userId: string,
    dto: UpdateContentDto,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
      true,
    );

    const post = await this.findPost(
      workspaceId,
      postId,
    );

    if (
      post.status !== ContentStatus.DRAFT
    ) {
      throw new BadRequestException(
        'Unschedule this content before editing',
      );
    }

    const title =
      dto.title === undefined
        ? undefined
        : dto.title.trim();

    const body =
      dto.body === undefined
        ? undefined
        : dto.body.trim();

    if (title === '' || body === '') {
      throw new BadRequestException(
        'Title and content cannot be blank',
      );
    }

    if (dto.socialAccountId) {
      await this.requireChannel(
        workspaceId,
        dto.socialAccountId,
      );
    }

    return this.prisma.contentPost.update({
      where: {
        id: postId,
      },
      data: {
        ...(title !== undefined
          ? { title }
          : {}),

        ...(body !== undefined
          ? { body }
          : {}),

        ...(dto.socialAccountId !== undefined
          ? {
              socialAccountId:
                dto.socialAccountId,
            }
          : {}),
      },
    });
  }

  // -------------------------------------------
  // SCHEDULE CONTENT
  // -------------------------------------------

  async schedule(
    workspaceId: string,
    postId: string,
    userId: string,
    scheduledAt: string,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
      true,
    );

    const post = await this.findPost(
      workspaceId,
      postId,
    );

    if (
      post.status !== ContentStatus.DRAFT
    ) {
      throw new BadRequestException(
        'Only drafts can be scheduled',
      );
    }

    if (!post.socialAccountId) {
      throw new BadRequestException(
        'Select a social account before scheduling',
      );
    }

    await this.requireChannel(
      workspaceId,
      post.socialAccountId,
    );

    // Require an explicit timezone.
    if (
      !/(Z|[+-]\d{2}:\d{2})$/i.test(
        scheduledAt,
      )
    ) {
      throw new BadRequestException(
        'Scheduled time must include a timezone',
      );
    }

    const date = new Date(scheduledAt);

    if (
      Number.isNaN(date.getTime()) ||
      date.getTime() <= Date.now() + 60000
    ) {
      throw new BadRequestException(
        'Choose a time at least one minute in the future',
      );
    }

    // Reset reliability tracking whenever
    // a draft begins a new scheduling cycle.
    return this.prisma.contentPost.update({
      where: {
        id: postId,
      },
      data: {
        status: ContentStatus.SCHEDULED,
        scheduledAt: date,

        processedAt: null,
        lastPublishError: null,

        attemptCount: 0,
        processingToken: null,
        processingLeaseUntil: null,
        processingStartedAt: null,
        lastAttemptAt: null,
        nextRetryAt: null,
      },
    });
  }

  // -------------------------------------------
  // RETURN SCHEDULED OR FAILED CONTENT TO DRAFT
  // -------------------------------------------

  async unschedule(
    workspaceId: string,
    postId: string,
    userId: string,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
      true,
    );

    const post = await this.findPost(
      workspaceId,
      postId,
    );

    if (
      post.status !== ContentStatus.SCHEDULED &&
      post.status !== ContentStatus.FAILED
    ) {
      throw new BadRequestException(
        'Only scheduled or failed content can return to drafts',
      );
    }

    // Reset the previous processing cycle.
    // This allows a previously failed post
    // to receive a fresh attempt budget.
    return this.prisma.contentPost.update({
      where: {
        id: postId,
      },
      data: {
        status: ContentStatus.DRAFT,
        scheduledAt: null,

        processedAt: null,
        lastPublishError: null,

        attemptCount: 0,
        processingToken: null,
        processingLeaseUntil: null,
        processingStartedAt: null,
        lastAttemptAt: null,
        nextRetryAt: null,
      },
    });
  }

  // -------------------------------------------
  // DELETE CONTENT
  // -------------------------------------------

  async remove(
    workspaceId: string,
    postId: string,
    userId: string,
  ) {
    await this.requireMember(
      workspaceId,
      userId,
      true,
    );

    const post = await this.findPost(
      workspaceId,
      postId,
    );

    if (
      post.status === ContentStatus.SCHEDULED
    ) {
      throw new BadRequestException(
        'Unschedule this content before deleting',
      );
    }

    await this.prisma.contentPost.delete({
      where: {
        id: postId,
      },
    });

    return {
      message: 'Content deleted',
    };
  }
}
