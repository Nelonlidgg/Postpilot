
import { NextResponse } from 'next/server';

import { backendRequest } from '@/lib/backend';
import {
  clearSessionCookies,
  getSessionTokens,
  hasValidOrigin,
} from '@/lib/session';

export async function POST(request: Request) {
  if (!hasValidOrigin(request)) {
    return NextResponse.json(
      { message: 'Invalid request origin' },
      { status: 403 },
    );
  }

  const { accessToken, refreshToken } =
    await getSessionTokens();

  let token = accessToken;

  // Obtain a valid access token before revoking the session
  // if the short-lived token has already expired.
  if (refreshToken) {
    try {
      const refresh = await backendRequest('auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });

      if (refresh.ok) {
        const data = await refresh.json() as {
          accessToken: string;
        };

        token = data.accessToken;
      }
    } catch {
      // We still clear the browser cookies below.
    }
  }

  if (token) {
    try {
      await backendRequest('auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // The browser can still discard its local session.
    }
  }

  const response = NextResponse.json({
    message: 'Signed out',
  });

  clearSessionCookies(response);

  return response;
}
