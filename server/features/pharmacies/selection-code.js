// A4: a code that goes with every pharmacy in the results. Owner: Sadat.
//
// The browser sends this code back to save a pharmacy. The server does not have
// to remember every search, and still knows that the details are really from
// OpenStreetMap: the code has a signature that only this server can make.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const CODE_MAX_LENGTH = 4096;

export function createSelectionCodes() {
  // A new secret at every start. Old codes then stop working, which is fine,
  // because they are only valid for ten minutes.
  const secret = randomBytes(32);
  const sign = (text) => createHmac("sha256", secret).update(text).digest();

  // The code is "details.signature", both as plain letters.
  function writeCode(details) {
    const text = Buffer.from(JSON.stringify(details)).toString("base64url");
    return `${text}.${sign(text).toString("base64url")}`;
  }

  // Returns the details, or null when this server did not make the code.
  function readCode(code) {
    const isCode =
      typeof code === "string" &&
      code.length <= CODE_MAX_LENGTH &&
      /^[\w-]+\.[\w-]{43}$/.test(code);
    if (!isCode) return null;
    const [text, signature] = code.split(".");
    const given = Buffer.from(signature, "base64url");
    const expected = sign(text);
    // A normal === stops at the first difference. The time it takes would tell an
    // attacker how much was right. This takes the same time always.
    const isOurs =
      given.length === expected.length && timingSafeEqual(given, expected);
    if (!isOurs) return null;
    return JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
  }

  return { writeCode, readCode };
}
