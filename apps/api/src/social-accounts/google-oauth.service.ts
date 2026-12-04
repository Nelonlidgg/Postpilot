
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

type GoogleTokens = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
};

type YouTubeChannel = {
  id: string;
  snippet?: {
    title?: string;
    thumbnails?: {
      default?: { url?: string };
    };
  };
};

@Injectable()
export class GoogleOAuthService {
  private config() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;

    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException(
        'Google OAuth is not configured',
      );
    }

    return { clientId, clientSecret, redirectUri };
  }

  getAuthorizationUrl(state: string): string {
    const { clientId, redirectUri } = this.config();

    const url = new URL(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );

    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set(
      'scope',
      'https://www.googleapis.com/auth/youtube.readonly',
    );
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('state', state);

    return url.toString();
  }

  async exchangeCode(code: string): Promise<GoogleTokens> {
    const { clientId, clientSecret, redirectUri } =
      this.config();

    const response = await fetch(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: {
          'Content-Type':
            'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Google token exchange failed',
      );
    }

    return (await response.json()) as GoogleTokens;
  }

  async getChannel(accessToken: string) {
    const url = new URL(
      'https://www.googleapis.com/youtube/v3/channels',
    );

    url.searchParams.set('part', 'snippet');
    url.searchParams.set('mine', 'true');

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Unable to retrieve YouTube channel',
      );
    }

    const data = (await response.json()) as {
      items?: YouTubeChannel[];
    };

    const channel = data.items?.[0];

    if (!channel) {
      throw new ServiceUnavailableException(
        'No YouTube channel was found for this account',
      );
    }

    return {
      providerAccountId: channel.id,
      displayName: channel.snippet?.title ?? 'YouTube channel',
      avatarUrl:
        channel.snippet?.thumbnails?.default?.url ?? null,
    };
  }

async refreshAccessToken(refreshToken: string) {
  const { clientId, clientSecret } = this.config();

  const response = await fetch(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: {
        'Content-Type':
          'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!response.ok) {
    throw new ServiceUnavailableException(
      'Google token refresh failed',
    );
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in?: number;
    scope?: string;
  };

  if (!data.access_token) {
    throw new ServiceUnavailableException(
      'Google did not return an access token',
    );
  }

  return data;
}

async revokeToken(token: string): Promise<void> {
  const response = await fetch(
    'https://oauth2.googleapis.com/revoke',
    {
      method: 'POST',
      headers: {
        'Content-Type':
          'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(15000),
    },
  );

  // Google may return 400 if the token was already invalid.
  if (response.status === 400) {
    return;
  }

  if (!response.ok) {
    throw new ServiceUnavailableException(
      'Google token revocation failed',
    );
  }
}
}

