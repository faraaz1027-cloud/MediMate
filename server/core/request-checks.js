// Checks that several features use to read a request safely.
// Use: const checks = createRequestChecks(stopWithError);

const PAGE_SIZE = 20;
const PAGE_SIZE_MAX = 100;

// A cursor remembers where the last page ended. It travels as plain text.
export function writeCursor(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function readCursor(text) {
  return JSON.parse(Buffer.from(text, "base64url").toString());
}

export function createRequestChecks(stopWithError) {
  function stopWithFieldError(path, message) {
    stopWithError(422, "VALIDATION_ERROR", "Correct the highlighted fields.", [
      { path, message },
    ]);
  }

  // Every saved record counts its changes. The browser sends back the number it
  // last saw, so two people cannot overwrite each other by accident.
  // `allowNew` accepts null, for a record that does not exist yet.
  function checkRevision(value, path = "expectedRevision", allowNew = false) {
    if (allowNew && value === null) return;
    if (!Number.isInteger(value) || value < 0) {
      stopWithFieldError(path, "Reload the page and try again.");
    }
  }

  function checkQuery(req, allowedNames = []) {
    const isKnown = Object.keys(req.query).every((name) =>
      allowedNames.includes(name),
    );
    const isText = Object.values(req.query).every(
      (value) => typeof value === "string",
    );
    if (!isKnown || !isText) {
      stopWithError(400, "INVALID_QUERY", "This search is not supported.");
    }
  }

  function readPageSize(req, maximum = PAGE_SIZE_MAX) {
    if (req.query.limit === undefined) return PAGE_SIZE;
    const size = Number(req.query.limit);
    if (!Number.isInteger(size) || size < 1 || size > maximum) {
      stopWithError(400, "INVALID_QUERY", `Limit must be 1–${maximum}.`);
    }
    return size;
  }

  return { stopWithFieldError, checkRevision, checkQuery, readPageSize };
}
