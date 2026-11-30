import axios from "axios";

const client = axios.create({
  adapter: "xhr",
  validateStatus: () => true,
  transformResponse: [(data) => data],
});

export async function axiosRequest(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (typeof FormData !== "undefined" && options.body instanceof FormData) {
    headers["Content-Type"] = "multipart/form-data";
  }
  let response;
  try {
    response = await client.request({
      url,
      method: options.method || "GET",
      headers,
      data: options.body,
      signal: options.signal,
      // XHR sends same-origin cookies regardless of this cross-origin flag.
      withCredentials: options.credentials === "include",
    });
  } catch (error) {
    if (axios.isCancel(error)) {
      const reason = options.signal?.reason;
      const abortError = new Error(reason?.message || "Request was aborted.");
      abortError.name = reason?.name || "AbortError";
      throw abortError;
    }
    throw error;
  }

  const data = response.data;
  // Keep the response interface expected by existing API error parsers.
  return {
    status: response.status,
    ok: response.status >= 200 && response.status < 300,
    headers: {
      get(name) {
        return response.headers?.get?.(name) ?? null;
      },
    },
    json: async () => {
      if (typeof data !== "string") return data;
      return JSON.parse(data);
    },
    text: async () => {
      if (typeof data === "string") return data;
      return data == null ? "" : JSON.stringify(data);
    },
  };
}
