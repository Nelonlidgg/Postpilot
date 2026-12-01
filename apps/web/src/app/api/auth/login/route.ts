
import { NextResponse } from 'next/server';

import {
  backendRequest,
  readBackendResponse,
} from '@/lib/backend';
import {
  hasValidOrigin,
  setSessionCookies,
} from '@/lib/session';

import type { AuthResponse } from '@/lib/types';

export async function POST(request: Request) {
  if (!hasValidOrigin(request)) {
    return NextResponse.json(
      { message: 'Invalid request origin' },
      { status: 403 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: 'Invalid request body' },
      { status: 400 },
    );
  }

  try {
    const result = await backendRequest('auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const data = await readBackendResponse(result);

    if (!result.ok) {
      return NextResponse.json(data, {
        status: result.status,
      });
    }

    const tokens = data as AuthResponse;

    const response = NextResponse.json({
      message: 'Logged in successfully',
    });

    setSessionCookies(response, tokens);

    return response;
  } catch {
    return NextResponse.json(
      { message: 'Authentication service unavailable' },
      { status: 502 },
    );
  }
}
