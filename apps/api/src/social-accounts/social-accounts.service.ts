
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  createHash,
  randomBytes,
} from 'node:crypto';

import {
  SocialConnectionStatus,
  SocialProvider,
  WorkspaceRole,
} from '../generated/prisma/enums.js';

import { PrismaService } from '../prisma/prisma.service.js';
import { GoogleOAuthService } from './google-oauth.service.js';

import {
  decryptToken,
  encryptToken,
} from './token-crypto.js';

const OAUTH_STATE_LIFETIME_MS = 10 * 60 * 1000;
const YOUTUBE_READ_SCOPE =
  'https://www.googleapis.com/auth/youtube.readonly';

@Injectable()
export class SocialAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleOAuthService,
  ) {}

  private hashState(state: string): string {
    return createHash('sha256')
      .update(state)
      .digest('hex');
  }

  private async getMembership(
    workspaceId: string,
    userId: string,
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

    return membership;
  }

  private async requireOwner(
    workspaceId: string,
    userId: string,
  ) {
    const membership = await this.getMembership(
      workspaceId,
      userId,
    );

    if (membership.role !== WorkspaceRole.OWNER) {
      throw new ForbiddenException(
        'Only workspace owners can manage social connections',
      );
    }
  }

  async listAccounts(
    workspaceId: string,
    userId: string,
  ) {
    await this.getMembership(workspaceId, userId);

    const accounts =
      await this.prisma.socialAccount.findMany({
        where: { workspaceId },
        select: {
          id: true,
          workspaceId: true,
          provider: true,
          providerAccountId: true,
          displayName: true,
          avatarUrl: true,
          status: true,
          tokenExpiresAt: true,
          createdAt: true,
          updatedAt: true,
          refreshTokenEnc: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    return accounts.map(
      ({ refreshTokenEnc, ...account }) => ({
        ...account,
        status:
          account.status === SocialConnectionStatus.CONNECTED &&
          !refreshTokenEnc &&
          account.tokenExpiresAt &&
          account.tokenExpiresAt.getTime() <= Date.now()
            ? SocialConnectionStatus.EXPIRED
            : account.status,
      }),
    );
  }

  async startYouTubeConnection(
    workspaceId: string,
    userId: string,
  ) {
    await this.requireOwner(workspaceId, userId);

    const state = randomBytes(32).toString('base64url');

    await this.prisma.socialOAuthAttempt.create({
      data: {
        stateHash: this.hashState(state),
        workspaceId,
        userId,
        provider: SocialProvider.YOUTUBE,
        expiresAt: new Date(
          Date.now() + OAUTH_STATE_LIFETIME_MS,
        ),
      },
    });

    return {
      authorizationUrl:
        this.google.getAuthorizationUrl(state),
    };
  }

  async completeGoogleConnection(
    state: string,
    code: string,
  ) {
    if (!state || !code) {
      throw new BadRequestException(
        'Missing OAuth authorization details',
      );
    }

    const stateHash = this.hashState(state);

    const attempt =
      await this.prisma.socialOAuthAttempt.findUnique({
        where: { stateHash },
      });

    if (
      !attempt ||
      attempt.provider !== SocialProvider.YOUTUBE ||
      attempt.consumedAt ||
      attempt.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Invalid or expired OAuth request',
      );
    }

    const consumed =
      await this.prisma.socialOAuthAttempt.updateMany({
        where: {
          id: attempt.id,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: {
          consumedAt: new Date(),
        },
      });

    if (consumed.count !== 1) {
      throw new BadRequestException(
        'OAuth request has already been used',
      );
    }

    // The initiating user must still own this workspace.
    await this.requireOwner(
      attempt.workspaceId,
      attempt.userId,
    );

    const tokens = await this.google.exchangeCode(code);

    if (!tokens.access_token) {
      throw new ServiceUnavailableException(
        'Google did not return an access token',
      );
    }

    const scopes = (tokens.scope ?? '')
      .split(' ')
      .filter(Boolean);

    if (!scopes.includes(YOUTUBE_READ_SCOPE)) {
      throw new BadRequestException(
        'Required YouTube permission was not granted',
      );
    }

    const channel = await this.google.getChannel(
      tokens.access_token,
    );

    const existing =
      await this.prisma.socialAccount.findUnique({
        where: {
          workspaceId_provider_providerAccountId: {
            workspaceId: attempt.workspaceId,
            provider: SocialProvider.YOUTUBE,
            providerAccountId:
              channel.providerAccountId,
          },
        },
      });

    const encryptedRefresh =
      tokens.refresh_token
        ? encryptToken(tokens.refresh_token)
        : existing?.refreshTokenEnc ?? null;

    const expiresAt = tokens.expires_in
      ? new Date(
          Date.now() + tokens.expires_in * 1000,
        )
      : null;

    return this.prisma.socialAccount.upsert({
      where: {
        workspaceId_provider_providerAccountId: {
          workspaceId: attempt.workspaceId,
          provider: SocialProvider.YOUTUBE,
          providerAccountId:
            channel.providerAccountId,
        },
      },
      create: {
        workspaceId: attempt.workspaceId,
        connectedById: attempt.userId,
        provider: SocialProvider.YOUTUBE,
        providerAccountId:
          channel.providerAccountId,
        displayName: channel.displayName,
        avatarUrl: channel.avatarUrl,
        status: SocialConnectionStatus.CONNECTED,
        accessTokenEnc:
          encryptToken(tokens.access_token),
        refreshTokenEnc: encryptedRefresh,
        tokenExpiresAt: expiresAt,
        scopes,
      },
      update: {
        connectedById: attempt.userId,
        displayName: channel.displayName,
        avatarUrl: channel.avatarUrl,
        status: SocialConnectionStatus.CONNECTED,
        accessTokenEnc:
          encryptToken(tokens.access_token),
        refreshTokenEnc: encryptedRefresh,
        tokenExpiresAt: expiresAt,
        scopes,
      },
      select: {
        id: true,
        workspaceId: true,
        provider: true,
        providerAccountId: true,
        displayName: true,
        avatarUrl: true,
        status: true,
      },
    });
  }

  async refreshYouTubeConnection(
    workspaceId: string,
    accountId: string,
    userId: string,
  ) {
    await this.requireOwner(workspaceId, userId);

    const account =
      await this.prisma.socialAccount.findFirst({
        where: {
          id: accountId,
          workspaceId,
          provider: SocialProvider.YOUTUBE,
        },
      });

    if (!account) {
      throw new NotFoundException(
        'Social account not found',
      );
    }

    if (!account.refreshTokenEnc) {
      await this.prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          status: SocialConnectionStatus.EXPIRED,
        },
      });

      throw new BadRequestException(
        'Reconnect this YouTube account through Google',
      );
    }

    let refreshed: Awaited<
      ReturnType<GoogleOAuthService['refreshAccessToken']>
    >;

    try {
      refreshed = await this.google.refreshAccessToken(
        decryptToken(account.refreshTokenEnc),
      );
    } catch {
      throw new ServiceUnavailableException(
        'Could not refresh the connection. Try reconnecting if the problem persists.',
      );
    }

    return this.prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accessTokenEnc:
          encryptToken(refreshed.access_token),
        tokenExpiresAt: refreshed.expires_in
          ? new Date(
              Date.now() +
                refreshed.expires_in * 1000,
            )
          : null,
        status: SocialConnectionStatus.CONNECTED,
      },
      select: {
        id: true,
        displayName: true,
        status: true,
        tokenExpiresAt: true,
      },
    });
  }

  async disconnect(
    workspaceId: string,
    accountId: string,
    userId: string,
  ) {
    await this.requireOwner(workspaceId, userId);

    const account =
      await this.prisma.socialAccount.findFirst({
        where: {
          id: accountId,
          workspaceId,
        },
      });

    if (!account) {
      throw new NotFoundException(
        'Social account not found',
      );
    }

    if (account.provider === SocialProvider.YOUTUBE) {
      const token = account.refreshTokenEnc
        ? decryptToken(account.refreshTokenEnc)
        : decryptToken(account.accessTokenEnc);

      await this.google.revokeToken(token);
    }

    await this.prisma.socialAccount.delete({
      where: { id: account.id },
    });

    return {
      message: 'Social account disconnected',
    };
  }
}
