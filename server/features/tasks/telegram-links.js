// C1: connects a person with their own Telegram account. Owner: Sahir.
//
// It takes three steps, so that nobody can connect the account of someone else:
//   1. Here, the person asks for a private link to the bot.
//   2. In Telegram, they open it and press Start. That proves the account.
//   3. Here, they confirm that this is their account, and agree to messages.
import { createHash, randomBytes } from "node:crypto";

const LINK_WORKS_MS = 10 * 60000;
const OPEN_LINKS_MAX = 5;

const hash = (text) => createHash("sha256").update(text).digest("hex");
// People only see the last four digits of an account.
const hideMost = (accountId) => "…" + String(accountId).slice(-4);

export function installTelegramLinks(app, core, sessions, telegram) {
  const { db, now, csrf, saveOnce, stopWithError } = core;
  const { parseId, checkAllowedFields, sendData } = core;
  const { authenticated, throttle } = sessions;

  // --- Helpers ---------------------------------------------------------------

  const findActiveLink = (req, dbSession) =>
    db.findOne(
      "ChannelLink",
      { userId: req.actorId, revokedAt: null },
      dbSession,
    );

  function stopBecauseLinked() {
    stopWithError(
      409,
      "ALREADY_LINKED",
      "Unlink the current Telegram account first.",
    );
  }

  const describeLink = (link) => ({
    id: String(link._id),
    provider: "telegram",
    revision: link.revision,
    accountHint: hideMost(link.telegramUserId),
    consentedAt: link.consentedAt,
  });

  // --- What is connected now -------------------------------------------------

  app.get("/me/channel-links", authenticated, async (req, res) => {
    const link = await findActiveLink(req);
    const challenges = await db.findMany(
      "ChannelChallenge",
      {
        userId: req.actorId,
        expiresAt: { $gt: now() },
        status: { $in: ["pending", "proposed"] },
      },
      OPEN_LINKS_MAX,
    );
    const worker = await db.findOne("WorkerState", { name: "telegram" });
    sendData(req, res, {
      configured: telegram.enabled,
      botUsername: telegram.username,
      workerLastActiveAt: worker?.lastActiveAt || null,
      links: link ? [describeLink(link)] : [],
      challenges: challenges.map((challenge) => ({
        id: String(challenge._id),
        revision: challenge.revision,
        status: challenge.status,
        expiresAt: challenge.expiresAt,
        accountHint: challenge.telegramUserId
          ? hideMost(challenge.telegramUserId)
          : null,
      })),
    });
  });

  // --- Step 1: a private link to the bot -------------------------------------

  app.post(
    "/me/channel-link-challenges",
    authenticated,
    csrf,
    throttle,
    async (req, res) => {
      const names = ["provider"];
      const body = checkAllowedFields(req.body, names, names);
      if (body.provider !== "telegram") {
        stopWithError(422, "VALIDATION_ERROR", "Choose Telegram.");
      }
      if (!telegram.enabled) {
        stopWithError(
          503,
          "TELEGRAM_NOT_CONFIGURED",
          "Telegram is not configured. Task workflows remain available.",
        );
      }

      // The code goes to the browser once. The database only gets its hash.
      let code = null;
      async function createLink(dbSession) {
        if (await findActiveLink(req, dbSession)) stopBecauseLinked();
        const open = await db.findMany(
          "ChannelChallenge",
          { userId: req.actorId, expiresAt: { $gt: now() } },
          OPEN_LINKS_MAX,
          dbSession,
        );
        if (open.length >= OPEN_LINKS_MAX) {
          stopWithError(
            429,
            "RATE_LIMITED",
            "Wait for an earlier challenge to expire.",
          );
        }
        code = randomBytes(32).toString("hex");
        const expiresAt = new Date(now().getTime() + LINK_WORKS_MS);
        const challenge = await db.insert(
          "ChannelChallenge",
          {
            userId: req.actorId,
            tokenHash: hash(code),
            expiresAt,
            status: "pending",
          },
          dbSession,
        );
        return {
          id: String(challenge._id),
          revision: challenge.revision,
          expiresAt,
        };
      }
      // saveOnce stores its answers, so the code is only added afterwards. The
      // same request sent again gets no code.
      const addLink = (answer) => ({
        ...answer,
        challengeUrl: code
          ? `https://t.me/${telegram.username}?start=${code}`
          : null,
      });
      await saveOnce(req, res, null, createLink, 201, null, addLink);
    },
  );

  // --- Step 3: confirm the account -------------------------------------------

  app.post(
    "/me/channel-link-challenges/:challengeId/confirm",
    authenticated,
    csrf,
    async (req, res) => {
      const names = ["expectedRevision", "consent"];
      const body = checkAllowedFields(req.body, names, names);
      if (body.consent !== true || !Number.isInteger(body.expectedRevision)) {
        stopWithError(
          422,
          "VALIDATION_ERROR",
          "Explicit Telegram notice consent and latest revision are required.",
        );
      }
      await saveOnce(
        req,
        res,
        null,
        (dbSession) => confirmAccount(req, dbSession),
        200,
      );
    },
  );

  async function confirmAccount(req, dbSession) {
    const challenge = await db.findOne(
      "ChannelChallenge",
      {
        _id: parseId(req.params.challengeId),
        userId: req.actorId,
        status: "proposed",
        expiresAt: { $gt: now() },
      },
      dbSession,
    );
    if (!challenge) {
      stopWithError(
        409,
        "LINK_NOT_READY",
        "Refresh linking status. Start the bot and confirm before expiry.",
      );
    }
    const used = await db.update(
      "ChannelChallenge",
      {
        _id: challenge._id,
        revision: req.body.expectedRevision,
        status: "proposed",
      },
      { status: "used" },
      dbSession,
    );
    if (!used) {
      stopWithError(409, "REVISION_CONFLICT", "Refresh linking status.");
    }

    // A person has one record. Connecting again reuses the old one.
    const old = await db.findOne(
      "ChannelLink",
      { userId: req.actorId },
      dbSession,
    );
    if (old && !old.revokedAt) stopBecauseLinked();
    const fields = {
      telegramUserId: challenge.telegramUserId,
      chatId: challenge.chatId,
      consentedAt: now(),
      revokedAt: null,
    };
    if (!old) {
      const link = { userId: req.actorId, ...fields };
      return describeLink(await db.insert("ChannelLink", link, dbSession));
    }
    const sameLink = { _id: old._id, revision: old.revision };
    return describeLink(
      await db.update("ChannelLink", sameLink, fields, dbSession),
    );
  }

  // --- Disconnect ------------------------------------------------------------

  app.delete(
    "/me/channel-links/:linkId",
    authenticated,
    csrf,
    async (req, res) => {
      checkAllowedFields(req.body ?? {}, []);
      req.body ??= {};
      await saveOnce(
        req,
        res,
        null,
        async (dbSession) => {
          const link = await db.findOne(
            "ChannelLink",
            { _id: parseId(req.params.linkId), userId: req.actorId },
            dbSession,
          );
          if (!link) stopWithError(404, "NOT_FOUND", "Record not found.");
          if (!link.revokedAt) await endLink(db, link, dbSession, now());
          return { unlinked: true };
        },
        200,
      );
    },
  );
}

async function endLink(db, link, dbSession, revokedAt) {
  const sameLink = { _id: link._id, revision: link.revision };
  await db.update("ChannelLink", sameLink, { revokedAt }, dbSession);
}

// --- Step 2: what people write to the bot --------------------------------------

// Only the worker calls this, with updates that come from Telegram itself.
export async function handleTelegramUpdate(db, update, now = () => new Date()) {
  const updateId = update?.update_id;
  if (!Number.isSafeInteger(updateId) || updateId < 0) return;

  async function handle(dbSession) {
    // After a crash, Telegram sends the same update again.
    const isKnown = await db.findOne(
      "TelegramReceipt",
      { updateId },
      dbSession,
    );
    if (isKnown) return;
    await db.insert("TelegramReceipt", { updateId }, dbSession);

    const { message } = update;
    if (!isPrivateText(message)) return;
    const account = {
      telegramUserId: String(message.from.id),
      chatId: String(message.chat.id),
    };
    if (message.text === "/stop") {
      const link = await db.findOne(
        "ChannelLink",
        { ...account, revokedAt: null },
        dbSession,
      );
      if (link) await endLink(db, link, dbSession, now());
      return;
    }
    // Pressing Start on our link sends "/start" with the code.
    const code = /^\/start ([a-f0-9]{64})$/.exec(message.text)?.[1];
    if (!code) return;
    const challenge = await db.findOne(
      "ChannelChallenge",
      {
        tokenHash: hash(code),
        status: "pending",
        expiresAt: { $gt: now() },
      },
      dbSession,
    );
    if (!challenge) return;
    await db.update(
      "ChannelChallenge",
      { _id: challenge._id, revision: challenge.revision, status: "pending" },
      { status: "proposed", ...account },
      dbSession,
    );
  }

  try {
    await db.transaction(handle);
  } catch (error) {
    // Another worker handled the same update at the same moment.
    const MONGO_DUPLICATE = 11000;
    if (error.code !== MONGO_DUPLICATE) throw error;
  }
}

// A message from one real person in a private chat. Not a group, and not a bot.
function isPrivateText(message) {
  const userId = message?.from?.id;
  return (
    message?.chat?.type === "private" &&
    message.from?.is_bot === false &&
    Number.isSafeInteger(userId) &&
    userId > 0 &&
    message.chat.id === userId &&
    typeof message.text === "string"
  );
}
