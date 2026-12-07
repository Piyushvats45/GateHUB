const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

function correlationId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `ui-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function apiRequest(path, { method = "GET", body, token, publicRequest = false, allow404 = false, onUnauthorized } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!publicRequest && token) headers.Authorization = `Bearer ${token}`;
  if (method !== "GET") headers["X-Correlation-ID"] = correlationId();

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401 && !publicRequest) {
    onUnauthorized?.();
    throw new Error("Your session expired. Please sign in again.");
  }
  if (response.status === 404 && allow404) return null;

  const contentType = response.headers.get("content-type") || "";
  const responseBody = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    let message = responseBody?.message || `Request failed with status ${response.status}`;
    if (responseBody?.errors) {
      const details = Object.entries(responseBody.errors)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" · ");
      if (details) message += ` — ${details}`;
    }
    throw new Error(message);
  }
  return responseBody;
}