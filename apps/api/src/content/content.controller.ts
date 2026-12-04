
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AccessTokenGuard } from '../auth/guards/access-token.guard.js';

import type { AuthenticatedRequest } from '../auth/types/auth.types.js';

import { ContentService } from './content.service.js';
import { CreateContentDto } from './dto/create-content.dto.js';
import { UpdateContentDto } from './dto/update-content.dto.js';
import { ScheduleContentDto } from './dto/schedule-content.dto.js';

@Controller('content')
@UseGuards(AccessTokenGuard)
export class ContentController {
  constructor(
    private readonly content: ContentService,
  ) {}

  @Get('workspaces/:workspaceId/posts')
  list(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.content.list(
      workspaceId,
      req.user.sub,
    );
  }

  @Post('workspaces/:workspaceId/posts')
  create(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateContentDto,
  ) {
    return this.content.create(
      workspaceId,
      req.user.sub,
      dto,
    );
  }

  @Patch('workspaces/:workspaceId/posts/:postId')
  update(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('postId', ParseUUIDPipe)
    postId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateContentDto,
  ) {
    return this.content.update(
      workspaceId,
      postId,
      req.user.sub,
      dto,
    );
  }

  @Post('workspaces/:workspaceId/posts/:postId/schedule')
  schedule(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('postId', ParseUUIDPipe)
    postId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: ScheduleContentDto,
  ) {
    return this.content.schedule(
      workspaceId,
      postId,
      req.user.sub,
      dto.scheduledAt,
    );
  }

  @Post('workspaces/:workspaceId/posts/:postId/unschedule')
  unschedule(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('postId', ParseUUIDPipe)
    postId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.content.unschedule(
      workspaceId,
      postId,
      req.user.sub,
    );
  }

  @Delete('workspaces/:workspaceId/posts/:postId')
  remove(
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('postId', ParseUUIDPipe)
    postId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.content.remove(
      workspaceId,
      postId,
      req.user.sub,
    );
  }
}
