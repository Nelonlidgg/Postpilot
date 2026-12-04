
import { NextResponse } from 'next/server';

import {
  backendRequest,
  readBackendResponse,
} from '@/lib/backend';

import {
  clearSessionCookies,
  getSessionTokens,
  hasValidOrigin,
  setSessionCookies,
} from '@/lib/session';

import type { AuthResponse } from '@/lib/types';

type Context = {
  params: Promise<{ path: string[] }>;
};

function allowedPath(parts: string[]) {
  const validSegment = (part: string) =>
    /^[a-zA-Z0-9_-]+$/.test(part);

  // -------------------------------------------
  // Authentication: current user
  // GET /auth/me
  // -------------------------------------------
  if (
    parts.length === 2 &&
    parts[0] === 'auth' &&
    parts[1] === 'me'
  ) {
    return true;
  }

  // -------------------------------------------
  // Workspace management — Phase 03/04
  // -------------------------------------------
  if (
    parts[0] === 'workspaces' &&
    parts.length <= 4 &&
    parts.every(validSegment)
  ) {
    return true;
  }

  // -------------------------------------------
  // Social account connections — Phase 05
  // -------------------------------------------
  if (parts[0] === 'social-accounts') {
    // GET /social-accounts/workspaces/:workspaceId
    if (
      parts.length === 3 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2])
    ) {
      return true;
    }

    // POST /social-accounts/workspaces/:workspaceId/youtube/connect
    if (
      parts.length === 5 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      parts[3] === 'youtube' &&
      parts[4] === 'connect'
    ) {
      return true;
    }

    // DELETE /social-accounts/workspaces/:workspaceId/:accountId
    if (
      parts.length === 4 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      validSegment(parts[3])
    ) {
      return true;
    }

    // POST /social-accounts/workspaces/:workspaceId/:accountId/refresh
    if (
      parts.length === 5 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      validSegment(parts[3]) &&
      parts[4] === 'refresh'
    ) {
      return true;
    }
  }

  // -------------------------------------------
  // Content creation and scheduling — Phase 06
  // -------------------------------------------
  if (parts[0] === 'content') {
    // GET /content/workspaces/:workspaceId/posts
    // POST /content/workspaces/:workspaceId/posts
    if (
      parts.length === 4 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      parts[3] === 'posts'
    ) {
      return true;
    }

    // PATCH /content/workspaces/:workspaceId/posts/:postId
    // DELETE /content/workspaces/:workspaceId/posts/:postId
    if (
      parts.length === 5 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      parts[3] === 'posts' &&
      validSegment(parts[4])
    ) {
      return true;
    }

    // POST /content/workspaces/:workspaceId/posts/:postId/schedule
    // POST /content/workspaces/:workspaceId/posts/:postId/unschedule
    if (
      parts.length === 6 &&
      parts[1] === 'workspaces' &&
      validSegment(parts[2]) &&
      parts[3] === 'posts' &&
      validSegment(parts[4]) &&
      (
        parts[5] === 'schedule' ||
        parts[5] === 'unschedule'
      )
    ) {
      return true;
    }
  }

  // Reject all other paths.
  return false;
}

async function proxy(
  request: Request,
  context: Context,
) {
  // Protect state-changing requests against
  // cross-origin submissions.
  if (
    request.method !== 'GET' &&
    !hasValidOrigin(request)
  ) {
    return NextResponse.json(
      { message: 'Invalid request origin' },
      { status: 403 },
    );
  }

  const { path } = await context.params;

  // Only permit explicitly approved API paths.
  if (!allowedPath(path)) {
    return NextResponse.json(
      { message: 'Route not available' },
      { status: 404 },
    );
  }

  const endpoint = path.join('/');
  const session = await getSessionTokens();

  if (
    !session.accessToken &&
    !session.refreshToken
  ) {
    return NextResponse.json(
      { message: 'Not authenticated' },
      { status: 401 },
    );
  }

  const body =
    request.method === 'GET'
      ? undefined
      : await request.text();

  async function forward(token: string) {
    return backendRequest(endpoint, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body,
    });
  }

  try {
    let result = session.accessToken
      ? await forward(session.accessToken)
      : null;

    let newTokens: AuthResponse | null = null;
    let refreshFailed = false;

    // Retry the request using a fresh access token
    // if the existing one has expired.
    if (
      (!result || result.status === 401) &&
      session.refreshToken
    ) {
      const refresh = await backendRequest(
        'auth/refresh',
        {
          method: 'POST',
          body: JSON.stringify({
            refreshToken: session.refreshToken,
          }),
        },
      );

      if (refresh.ok) {
        newTokens =
          (await refresh.json()) as AuthResponse;

        result = await forward(
          newTokens.accessToken,
        );
      } else {
        refreshFailed = true;
      }
    }

    if (refreshFailed) {
      const response = NextResponse.json(
        { message: 'Session expired' },
        { status: 401 },
      );

      clearSessionCookies(response);
      return response;
    }

    if (!result) {
      return NextResponse.json(
        { message: 'Not authenticated' },
        { status: 401 },
      );
    }

    const data = await readBackendResponse(
      result,
    );

    const response = NextResponse.json(
      data,
      {
        status: result.status,
      },
    );

    // Store refreshed tokens securely in
    // the existing HTTP-only cookies.
    if (newTokens) {
      setSessionCookies(
        response,
        newTokens,
      );
    }

    response.headers.set(
      'Cache-Control',
      'no-store',
    );

    return response;
  } catch {
    return NextResponse.json(
      {
        message: 'Backend service unavailable',
      },
      { status: 502 },
    );
  }
}

export async function GET(
  request: Request,
  context: Context,
) {
  return proxy(request, context);
}

export async function POST(
  request: Request,
  context: Context,
) {
  return proxy(request, context);
}

export async function PATCH(
  request: Request,
  context: Context,
) {
  return proxy(request, context);
}

export async function DELETE(
  request: Request,
  context: Context,
) {
  return proxy(request, context);
}
