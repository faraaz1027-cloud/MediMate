// Account: create an account, sign in and out, your own name, and new patients.
// Shared by all features.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createRequestChecks } from "../../core/request-checks.js";
import { ALL_RIGHTS, OWNER_ONLY_RIGHT } from "../../core/rights.js";
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  WRONG_PASSWORDS_MAX,
  WRONG_PASSWORDS_PAUSE_MS,
  checkTimeZone,
} from "./rules.js";

// Slow on purpose, so that nobody can try millions of passwords.
const hashPassword = promisify(scrypt);
const HASH_BYTES = 64;

export function installAccount(app, core, sessions) {
  const { db, now, csrf, saveOnce, stopWithError } = core;
  const { checkAllowedFields, readText, toPublic, sendData } = core;
  const { authenticated, throttle, startSession, endSession } = sessions;
  const { checkRevision } = createRequestChecks(stopWithError);

  // --- Create an account, sign in and sign out -------------------------------

  // Gives the page its token against forged requests, before anyone signs in.
  app.get("/auth/csrf", async (req, res) => {
    const csrfToken = req.session?.csrfToken || (await startSession(req, res));
    sendData(req, res, { csrfToken });
  });

  app.post("/auth/register", throttle, csrf, async (req, res) => {
    const names = ["email", "password", "displayName"];
    const body = checkAllowedFields(req.body, names, names);
    const { email, password } = readSignIn(body);
    const displayName = readName(body);
    const salt = randomBytes(16).toString("hex");
    const hashed = await hashPassword(password, salt, HASH_BYTES);

    // Everyone starts with one patient: themselves.
    const { user, patient } = await db.transaction(async (dbSession) => {
      const newUser = await db.insert(
        "User",
        {
          emailNormalized: email,
          displayName,
          passwordHash: `${salt}:${hashed.toString("hex")}`,
        },
        dbSession,
      );
      const newPatient = await db.insert(
        "Patient",
        {
          ownerUserId: newUser._id,
          displayName,
          timezone: "Asia/Dhaka",
          status: "active",
        },
        dbSession,
      );
      return { user: newUser, patient: newPatient };
    });

    const csrfToken = await startSession(req, res, user._id);
    const data = {
      user: { id: String(user._id), email, displayName },
      patientId: String(patient._id),
      csrfToken,
    };
    sendData(req, res, data, 201);
  });

  app.post("/auth/login", throttle, csrf, async (req, res) => {
    const names = ["email", "password"];
    const body = checkAllowedFields(req.body, names, names);
    const { email, password } = readSignIn(body);
    const key = req.ip + "|" + email;
    checkWrongPasswords(key, res);

    const user = await db.findOne("User", { emailNormalized: email });
    // Without a user, compare with a hash that never matches. The answer then
    // takes equally long, and does not give away which emails exist.
    const noHash = "invalid:" + "00".repeat(HASH_BYTES);
    const [salt, savedHash] = (user?.passwordHash || noHash).split(":");
    const given = await hashPassword(password, salt, HASH_BYTES);
    const isRight = timingSafeEqual(given, Buffer.from(savedHash, "hex"));
    if (!user || !isRight) {
      countWrongPassword(key);
      stopWithError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    wrongPasswords.delete(key);
    sendData(req, res, {
      user: {
        id: String(user._id),
        email: user.emailNormalized,
        displayName: user.displayName,
      },
      csrfToken: await startSession(req, res, user._id),
    });
  });

  app.post("/auth/logout", authenticated, csrf, async (req, res) => {
    await endSession(req, res);
    res.sendStatus(204);
  });

  // Too many wrong passwords for one email, from one network, pause only that
  // pair. Other people and other networks can still sign in.
  const wrongPasswords = new Map();

  function getRecentMistakes(key) {
    const recent = wrongPasswords.get(key);
    return recent && recent.until > now().getTime() ? recent : null;
  }

  function checkWrongPasswords(key, res) {
    const recent = getRecentMistakes(key);
    if (!recent || recent.count < WRONG_PASSWORDS_MAX) return;
    const secondsLeft = (recent.until - now().getTime()) / 1000;
    res.set("Retry-After", String(Math.ceil(secondsLeft)));
    stopWithError(
      429,
      "RATE_LIMITED",
      "Too many wrong passwords for this email. Wait five minutes and try again.",
    );
  }

  function countWrongPassword(key) {
    if (wrongPasswords.size > 10000) wrongPasswords.clear();
    const recent = getRecentMistakes(key) || {
      count: 0,
      until: now().getTime() + WRONG_PASSWORDS_PAUSE_MS,
    };
    recent.count += 1;
    wrongPasswords.set(key, recent);
  }

  function readSignIn(body) {
    const email = readText(body.email, "email", EMAIL_MAX_LENGTH).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      stopWithError(422, "VALIDATION_ERROR", "Valid email required.", [
        { path: "email", message: "Enter a valid email address." },
      ]);
    }
    const { password } = body;
    const isLengthRight =
      typeof password === "string" &&
      password.length >= PASSWORD_MIN_LENGTH &&
      password.length <= PASSWORD_MAX_LENGTH;
    if (!isLengthRight) {
      const range = `${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH}`;
      stopWithError(
        422,
        "VALIDATION_ERROR",
        `Password must contain ${range} characters.`,
        [{ path: "password", message: `Enter ${range} characters.` }],
      );
    }
    return { email, password };
  }

  function readName(body) {
    return readText(body.displayName, "displayName", NAME_MAX_LENGTH);
  }

  // --- Your own account ------------------------------------------------------

  // Who is signed in, and which patients they can open with which rights.
  app.get("/auth/me", authenticated, async (req, res) => {
    const user = await db.findOne("User", { _id: req.actorId });
    sendData(req, res, {
      id: String(user._id),
      email: user.emailNormalized,
      displayName: user.displayName,
      revision: user.revision,
      permissionCatalog: ALL_RIGHTS.filter((one) => one !== OWNER_ONLY_RIGHT),
      patients: await findPatients(req.actorId),
    });
  });

  async function findPatients(userId) {
    const grants = await db.findMany(
      "AccessGrant",
      { userId, revokedAt: null },
      1000,
    );
    const rightsByPatient = new Map(
      grants.map((grant) => [String(grant.patientId), grant.permissions]),
    );
    const isMineOrShared = {
      $or: [
        { ownerUserId: userId },
        { _id: { $in: grants.map((grant) => grant.patientId) } },
      ],
    };
    const patients = await db.findMany(
      "Patient",
      { status: "active", ...isMineOrShared },
      100,
    );
    return patients.map((patient) => {
      const isOwner = String(patient.ownerUserId) === String(userId);
      const givenRights = rightsByPatient.get(String(patient._id)) || [];
      return {
        id: String(patient._id),
        displayName: patient.displayName,
        timezone: patient.timezone,
        revision: patient.revision,
        role: isOwner ? "owner" : "caregiver",
        permissions: isOwner ? ALL_RIGHTS : givenRights,
      };
    });
  }

  app.patch("/me", authenticated, csrf, async (req, res) => {
    const names = ["displayName", "expectedRevision"];
    const body = checkAllowedFields(req.body, names, names);
    const displayName = readName(body);
    checkRevision(body.expectedRevision);

    async function changeName(dbSession) {
      const user = await db.update(
        "User",
        { _id: req.actorId, revision: body.expectedRevision },
        { displayName },
        dbSession,
      );
      if (!user) {
        stopWithError(
          409,
          "REVISION_CONFLICT",
          "Reload your profile and retry.",
        );
      }
      return {
        id: String(user._id),
        displayName: user.displayName,
        email: user.emailNormalized,
        revision: user.revision,
      };
    }
    await saveOnce(req, res, null, changeName, 200);
  });

  app.post("/patients", authenticated, csrf, async (req, res) => {
    const names = ["displayName", "timezone"];
    const body = checkAllowedFields(req.body, names, names);
    const patient = {
      ownerUserId: req.actorId,
      displayName: readName(body),
      timezone: checkTimeZone(body.timezone),
      status: "active",
    };
    await saveOnce(req, res, null, async (dbSession) =>
      toPublic(await db.insert("Patient", patient, dbSession)),
    );
  });
}
