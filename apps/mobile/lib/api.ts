export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message);
  }
}

let token: string | null = null;
let onSignedOut: () => void = () => {};
export const setToken = (value: string | null) => void (token = value);
export const setSignedOutHandler = (handler: () => void) => void (onSignedOut = handler);

export async function api<T = void>(path: string, method = "GET", body?: unknown): Promise<T> {
  const sent = token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      signal: controller.signal,
      credentials: "omit",
      headers: { "x-rivbend-client": "mobile", ...(sent && { authorization: `Bearer ${sent}` }), ...(body !== undefined && { "content-type": "application/json" }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("We can't reach Rivbend. Check your connection and try again.", "offline", 0);
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // The session ended elsewhere, such as after a password change.
    if (response.status === 401 && sent && sent === token) onSignedOut();
    throw new ApiError(data?.error?.message ?? "Something went wrong. Please try again.", data?.error?.code ?? "unknown", response.status);
  }
  return data as T;
}
export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Please try again.");
