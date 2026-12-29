export class RequestError extends Error {
  constructor(message: string, readonly code: string, readonly field?: string) {
    super(message);
  }
}

export async function request<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new RequestError("We couldn't reach Rivbend. Check your connection and try again.", "offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new RequestError(data?.error?.message ?? "Something went wrong. Please try again.", data?.error?.code ?? "unknown", data?.error?.field);
  }
  return data as T;
}
