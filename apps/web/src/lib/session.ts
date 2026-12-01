
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import type { AuthResponse } from './types';

const accessCookie = 'postpilot_access';
const refreshCookie = 'postpilot_refresh';

const isProduction = process.env.NODE_ENV === 'production';

export async function getSessionTokens() {
  const store = await cookies();

  return {
    accessToken: store.get(accessCookie)?.value,
    refreshToken: store.get(refreshCookie)?.value,
  };
}

export function setSessionCookies(
  response: NextResponse,
  tokens: AuthResponse,
) {
  const options = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
  };

  response.cookies.set(accessCookie, tokens.accessToken, {
    ...options,
    maxAge: 15 * 60,
  });

  response.cookies.set(refreshCookie, tokens.refreshToken, {
    ...options,
    maxAge: 7 * 24 * 60 * 60,
  });
}

export function clearSessionCookies(
  response: NextResponse,
) {
  for (const name of [accessCookie, refreshCookie]) {
    response.cookies.set(name, '', {
      path: '/',
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      maxAge: 0,
    });
  }
}

export function hasValidOrigin(request: Request) {
  const origin = request.headers.get('origin');

  return origin === new URL(request.url).origin;
}
