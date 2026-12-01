
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
  typeof data?.message === 'string'
    ? data.message
    : Array.isArray(data?.message)
      ? data.message.join(', ')
      : `Request failed (${response.status})`;

    throw new ApiError(message, response.status);
  }

  return data as T;
}
