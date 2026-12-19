// Reads what the browser sends. Nothing from a request is used before one of
// these checks has seen it.
import mongoose from "mongoose";
import { stopWithError } from "./errors.js";

const TEXT_MAX_LENGTH = 200;

export function isId(value) {
  return typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
}

// Turns the text of an ID into the kind of ID that MongoDB uses.
export function parseId(value) {
  if (!isId(value)) stopWithError(400, "INVALID_ID", "Invalid identifier.");
  return new mongoose.Types.ObjectId(value);
}

// Refuses fields that a route does not know, and missing required ones.
export function checkAllowedFields(body, allowed, required = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    stopWithError(422, "VALIDATION_ERROR", "Object body required.");
  }
  const unknown = Object.keys(body).find((name) => !allowed.includes(name));
  if (unknown) {
    stopWithError(422, "VALIDATION_ERROR", "Unknown field.", [
      { path: unknown, message: "Field is not accepted." },
    ]);
  }
  const missing = required.find((name) => body[name] === undefined);
  if (missing) {
    stopWithError(422, "VALIDATION_ERROR", "Required field missing.", [
      { path: missing, message: "Required." },
    ]);
  }
  return body;
}

// Returns the text without spaces around it. `path` is the name of the field.
export function readText(value, path, maxLength = TEXT_MAX_LENGTH) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > maxLength) {
    stopWithError(422, "VALIDATION_ERROR", "Correct the highlighted fields.", [
      { path, message: `Enter 1–${maxLength} characters.` },
    ]);
  }
  return text;
}

// Turns a database record into plain data for the browser: `_id` becomes `id`,
// and exact numbers become text.
export function toPublic(record) {
  if (!record) return record;
  const data = JSON.parse(JSON.stringify(record), (_name, value) =>
    value?.$numberDecimal === undefined ? value : value.$numberDecimal,
  );
  const { _id, __v, ...fields } = data;
  return { ...fields, id: _id };
}
