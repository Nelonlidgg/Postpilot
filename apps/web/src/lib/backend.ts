
const API_BASE_URL =
  process.env.API_BASE_URL ??
  'http://127.0.0.1:4000/api/v1';

export async function backendRequest(
  path: string,
  options: RequestInit = {},
) {
  return fetch(`${API_BASE_URL}/${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    cache: 'no-store',
  });
}

export async function readBackendResponse(
  response: Response,
) {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: text };
  }
}
