// Keeps people signed in, and protects changes against other websites.
//
// The browser holds a secret cookie. The database only has a hash of it, so a
// copy of the database does not let anyone sign in.
import { createHash, randomBytes } from "node:crypto";
import { ApiError } from "./errors.js";

const COOKIE_NAME = "medimate_session";
const COOKIE_PATH = "/api/v1";
const SESSION_HOURS = 8;
const HOUR_IN_MS = 3600000;
const MINUTE_IN_MS = 60000;

// Requests to one address, from one network, in one minute. Signing in allows
// more, because wrong passwords have their own strict limit.
const REQUESTS_PER_MINUTE = 10;
const SIGN_INS_PER_MINUTE = 30;

const hash = (text) => createHash("sha256").update(text).digest("hex");

export function createSessions({ db, now, secure, origins }) {
  const cookieOptions = {
    path: COOKIE_PATH,
    httpOnly: true, // JavaScript on the page cannot read it
    secure, // only over https
    sameSite: "lax",
  };

  // The first step of every request: who is this? Nobody is fine too.
  async function readSession(req, _res, next) {
    try {
      const token = readCookie(req);
      if (token) {
        req.session = await db.findOne("Session", {
          tokenHash: hash(token),
          expiresAt: { $gt: now() },
        });
      }
      next();
    } catch (error) {
      next(error);
    }
  }

  // Starts a new session and returns its token against forged requests.
  async function startSession(req, res, userId) {
    if (req.session) await db.remove("Session", { _id: req.session._id });
    const token = randomBytes(32).toString("hex");
    const csrfToken = randomBytes(32).toString("hex");
    const maxAge = SESSION_HOURS * HOUR_IN_MS;
    await db.insert("Session", {
      tokenHash: hash(token),
      csrfToken,
      userId,
      expiresAt: new Date(now().getTime() + maxAge),
    });
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge });
    return csrfToken;
  }

  async function endSession(req, res) {
    await db.remove("Session", { _id: req.session._id });
    res.clearCookie(COOKIE_NAME, cookieOptions);
  }

  // A step in front of routes that need someone who is signed in.
  function authenticated(req, _res, next) {
    if (!req.session?.userId) {
      return next(new ApiError(401, "UNAUTHENTICATED", "Sign in to continue."));
    }
    req.actorId = req.session.userId;
    return next();
  }

  // A step in front of every change. Another website can make a browser send our
  // cookie, but it can never read this token.
  function csrf(req, _res, next) {
    const origin = req.headers.origin;
    if (origin && !origins.includes(origin)) {
      return next(
        new ApiError(403, "ORIGIN_REJECTED", "Origin is not permitted."),
      );
    }
    if (!req.session || req.get("X-CSRF-Token") !== req.session.csrfToken) {
      return next(
        new ApiError(
          403,
          "CSRF_REJECTED",
          "Refresh the session token and retry.",
        ),
      );
    }
    return next();
  }

  // A step that slows down someone who sends too many requests.
  const visits = new Map();
  function throttle(req, res, next) {
    const key = req.ip + ":" + req.path;
    const time = now().getTime();
    const isSignIn = req.path === "/auth/login";
    const limit = isSignIn ? SIGN_INS_PER_MINUTE : REQUESTS_PER_MINUTE;

    if (visits.size > 10000) visits.clear(); // do not fill the memory
    const earlier = visits.get(key);
    const isSameMinute = earlier && earlier.until > time;
    const visit = isSameMinute
      ? earlier
      : { count: 0, until: time + MINUTE_IN_MS };
    visit.count += 1;
    visits.set(key, visit);

    if (visit.count > limit) {
      res.set("Retry-After", "60");
      return next(
        new ApiError(429, "RATE_LIMITED", "Please retry in one minute."),
      );
    }
    return next();
  }

  return {
    readSession,
    startSession,
    endSession,
    authenticated,
    csrf,
    throttle,
  };
}

function readCookie(req) {
  const cookies = (req.headers.cookie || "").split(";");
  const start = COOKIE_NAME + "=";
  const ours = cookies
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(start));
  const token = ours?.slice(start.length) || "";
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}
