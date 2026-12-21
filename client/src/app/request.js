// Sends one request to our own server and turns every problem into a
// RequestError with a message that people can read.
const API_PATH = "/api/v1";

export class RequestError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.status = details.status ?? 0;
    this.code = details.code ?? "NETWORK_ERROR";
    // Which form fields are wrong: [{ path, message }]
    this.fields = details.fields ?? [];
  }
}

export async function request(path, options = {}) {
  const { responseType, ...fetchOptions } = options;
  const response = await send(path, fetchOptions);

  if (response.status === 204) return null; // Done, and nothing to send back.
  if (response.ok && responseType === "blob") return readPdf(response);

  const body = await readJson(response);
  if (!response.ok) throw readServerError(response, body);
  if (!body || typeof body !== "object" || !("data" in body)) {
    throw unexpectedResponse(response);
  }
  return body;
}

async function send(path, options) {
  try {
    return await fetch(API_PATH + path, {
      credentials: "same-origin",
      ...options,
    });
  } catch (error) {
    // The page stopped the request itself, because nobody needs it any more.
    if (error.name === "AbortError") throw error;
    throw new RequestError(
      "Cannot reach the server. Check your connection and retry.",
    );
  }
}

async function readPdf(response) {
  const type = response.headers.get("Content-Type") || "";
  if (!type.includes("application/pdf")) throw unexpectedResponse(response);
  return { data: await response.blob() };
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    // For example an error page of a proxy. People must never see its HTML.
    throw unexpectedResponse(response);
  }
}

function readServerError(response, body) {
  const error = body?.error || {};
  const fields = Array.isArray(error.fields) ? error.fields : [];
  return new RequestError(error.message || "Request failed. Please retry.", {
    status: response.status,
    code: error.code,
    fields: fields.filter((field) => field.path && field.message),
  });
}

function unexpectedResponse(response) {
  return new RequestError(
    "The server returned an unexpected response. Please retry.",
    { status: response.status },
  );
}
