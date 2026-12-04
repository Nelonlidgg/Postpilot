
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';

import type { Response } from 'express';

import { AccessTokenGuard } from '../auth/guards/access-token.guard.js';

import type {
  AuthenticatedRequest,
} from '../auth/types/auth.types.js';

import { SocialAccountsService } from './social-accounts.service.js';

@Controller('social-accounts')
export class SocialAccountsController {
  constructor(
    private readonly socialAccounts: SocialAccountsService,
  ) {}

  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() response: Response,
  ) {
    const webAppUrl = process.env.WEB_APP_URL;

    if (!webAppUrl) {
      throw new BadRequestException(
        'WEB_APP_URL is not configured',
      );
    }

    const redirect = new URL(
      '/social-accounts',
      webAppUrl,
    );

    try {
      if (error || !code || !state) {
        redirect.searchParams.set(
          'error',
          'Authorization was cancelled or incomplete',
        );
      } else {
        await this.socialAccounts.completeGoogleConnection(
          state,
          code,
        );

        redirect.searchParams.set(
          'connected',
          'youtube',
        );
      }
    } catch {
      // Avoid exposing provider responses or tokens
      // in browser redirect URLs.
      redirect.searchParams.set(
        'error',
        'Could not connect YouTube. Please try again.',
      );
    }

    return response.redirect(303, redirect.toString());
  }

  @Get('workspaces/:workspaceId')
  @UseGuards(AccessTokenGuard)
  list(
    @Req() request: AuthenticatedRequest,
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
  ) {
    return this.socialAccounts.listAccounts(
      workspaceId,
      request.user.sub,
    );
  }

  @Post('workspaces/:workspaceId/youtube/connect')
  @UseGuards(AccessTokenGuard)
  connectYouTube(
    @Req() request: AuthenticatedRequest,
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
  ) {
    return this.socialAccounts.startYouTubeConnection(
      workspaceId,
      request.user.sub,
    );
  }

  @Post('workspaces/:workspaceId/:accountId/refresh')
  @UseGuards(AccessTokenGuard)
  refresh(
    @Req() request: AuthenticatedRequest,
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('accountId', ParseUUIDPipe)
    accountId: string,
  ) {
    return this.socialAccounts.refreshYouTubeConnection(
      workspaceId,
      accountId,
      request.user.sub,
    );
  }

  @Delete('workspaces/:workspaceId/:accountId')
  @UseGuards(AccessTokenGuard)
  disconnect(
    @Req() request: AuthenticatedRequest,
    @Param('workspaceId', ParseUUIDPipe)
    workspaceId: string,
    @Param('accountId', ParseUUIDPipe)
    accountId: string,
  ) {
    return this.socialAccounts.disconnect(
      workspaceId,
      accountId,
      request.user.sub,
    );
  }
}
