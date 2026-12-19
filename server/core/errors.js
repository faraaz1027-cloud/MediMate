// An error that the browser may see. Every other error becomes a general message,
// so that no internal details can leak.

export class ApiError extends Error {
  // `fields` says which form fields are wrong: [{ path, message }]
  constructor(status, code, message, fields = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// Stops the request. Use: if (!task) stopWithError(404, "NOT_FOUND", "...");
export function stopWithError(status, code, message, fields) {
  throw new ApiError(status, code, message, fields);
}

// The last step of the API: turns any error into an answer for the browser.
// Express needs all four parameters to see that this handles errors.
export function sendError(error, req, res, _next) {
  const { status, code, message } = describeError(error);
  res.status(status).json({
    error: { code, message, fields: error.fields || [] },
    meta: { requestId: req.requestId },
  });
}

const MONGO_DUPLICATE = 11000;

function describeError(error) {
  if (error instanceof ApiError) return error;
  if (error.type === "entity.parse.failed") {
    return { status: 400, code: "INVALID_JSON", message: "Invalid JSON." };
  }
  if (error.type === "entity.too.large") {
    return {
      status: 413,
      code: "REQUEST_TOO_LARGE",
      message: "Request is too large.",
    };
  }
  if (error.code === MONGO_DUPLICATE) {
    return {
      status: 409,
      code: "DUPLICATE_RECORD",
      message: "A matching record already exists.",
    };
  }
  return {
    status: 503,
    code: "DEPENDENCY_UNAVAILABLE",
    message:
      "Database operation unavailable. Check MongoDB and replica-set setup.",
  };
}
