
const configuredApiUrl =
  process.env.API_BASE_URL;

function getApiBaseUrl(): string {
  if (!configuredApiUrl) {
    if (
      process.env.NODE_ENV === 'production'
    ) {
      throw new Error(
        'API_BASE_URL is required in production',
      );
    }

    return 'http://127.0.0.1:4000/api/v1';
  }

  const url = new URL(configuredApiUrl);

  if (
    url.protocol !== 'http:' &&
    url.protocol !== 'https:'
  ) {
    throw new Error(
      'Invalid API_BASE_URL protocol',
    );
  }

  return url.toString().replace(/\/+$/, '');
}

export async function backendRequest(
  path: string,
  options: RequestInit = {},
) {
  const baseUrl = getApiBaseUrl();

  const endpoint =
    path.replace(/^\/+/, '');

  return fetch(
    `${baseUrl}/${endpoint}`,
    {
      ...options,

      headers: {
        'Content-Type':
          'application/json',

        ...options.headers,
      },

      cache: 'no-store',

      // Avoid indefinitely hanging
      // server-side API proxy requests.
      signal:
        options.signal ??
        AbortSignal.timeout(15000),
    },
  );
}

export async function readBackendResponse(
  response: Response,
) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(
      text,
    ) as unknown;
  } catch {
    return {
      message: text,
    };
  }
}
