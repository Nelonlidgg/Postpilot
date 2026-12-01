
import { NextResponse } from 'next/server';

import {
  backendRequest,
  readBackendResponse,
} from '@/lib/backend';
import { hasValidOrigin } from '@/lib/session';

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
    const result = await backendRequest('auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const data = await readBackendResponse(result);

    return NextResponse.json(data, {
      status: result.status,
    });
  } catch {
    return NextResponse.json(
      { message: 'Registration service unavailable' },
      { status: 502 },
    );
  }
}
