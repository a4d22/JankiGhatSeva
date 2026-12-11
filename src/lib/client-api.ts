// Small fetch helpers for client components. Errors carry the API's machine-readable code,
// which the UI translates with tError(code).

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly data: Record<string, unknown>;

  constructor(code: string, status: number, data: Record<string, unknown> = {}) {
    super(code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

async function send<T>(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("network", 0);
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(typeof data.error === "string" ? data.error : "generic", res.status, data);
  }
  return data as T;
}

export const getJson = <T>(url: string) => send<T>("GET", url);
export const postJson = <T>(url: string, body: unknown) => send<T>("POST", url, body);
export const patchJson = <T>(url: string, body: unknown) => send<T>("PATCH", url, body);
export const deleteJson = <T>(url: string) => send<T>("DELETE", url);
