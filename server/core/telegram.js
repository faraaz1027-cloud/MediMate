// Talks to Telegram. The messages never name a patient or a medicine, because
// Telegram is another company and others may see the phone's screen.

const TASK_TEXT =
  "MediMate: an assigned task has an update. Sign in to review your caregiver tasks.";
const DOSE_TEXT =
  "MediMate: a scheduled dose needs your attention. Sign in to review your doses and record what happened.";

const ANSWER_MAX_BYTES = 256 * 1024;

// `uncertain` is true when the message may have arrived after all.
export class TelegramError extends Error {
  constructor(code, uncertain = false) {
    super(code);
    this.code = code;
    this.uncertain = uncertain;
  }
}

export function createTelegram({
  token = process.env.TELEGRAM_BOT_TOKEN || "",
  username = process.env.TELEGRAM_BOT_USERNAME || "",
  fetchImpl = fetch,
  timeoutMs = 8000,
} = {}) {
  // Without a real token, everything else still works. Messages are then saved
  // as "not sent".
  const enabled =
    /^\d+:[A-Za-z0-9_-]{20,}$/.test(token) &&
    /^[A-Za-z0-9_]{5,32}$/.test(username);

  async function askTelegram(method, body, timeout = timeoutMs) {
    if (!enabled) throw new TelegramError("NOT_CONFIGURED");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetchImpl(
        `https://api.telegram.org/bot${token}/${method}`,
        {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );
      return readAnswer(response.ok, await readJson(response));
    } catch (error) {
      if (error instanceof TelegramError) throw error;
      // The connection broke, so nobody knows whether Telegram got it.
      throw new TelegramError("OUTCOME_UNKNOWN", true);
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendMessage(chatId, text) {
    const message = await askTelegram("sendMessage", { chat_id: chatId, text });
    if (!Number.isSafeInteger(message?.message_id)) {
      throw new TelegramError("RESPONSE_INVALID", true);
    }
    return { messageId: String(message.message_id) };
  }

  return {
    enabled,
    username: enabled ? username : null,
    sendTaskNotice: (chatId) => sendMessage(chatId, TASK_TEXT),
    sendDoseNotice: (chatId) => sendMessage(chatId, DOSE_TEXT),

    // New messages to the bot. `offset` skips the ones that were handled.
    async updates(offset) {
      const updates = await askTelegram(
        "getUpdates",
        { offset, limit: 25, timeout: 5, allowed_updates: ["message"] },
        15000,
      );
      if (!Array.isArray(updates)) throw new TelegramError("RESPONSE_INVALID");
      return updates;
    },
  };
}

// Reads the answer piece by piece, and stops when it is far too long.
async function readJson(response) {
  const reader = response.body.getReader();
  const pieces = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > ANSWER_MAX_BYTES) {
      await reader.cancel();
      throw new TelegramError("RESPONSE_INVALID", true);
    }
    pieces.push(Buffer.from(value));
  }
  try {
    return JSON.parse(Buffer.concat(pieces).toString("utf8"));
  } catch {
    throw new TelegramError("RESPONSE_INVALID", true);
  }
}

const refusals = { 429: "RATE_LIMITED", 403: "RECIPIENT_BLOCKED" };

function readAnswer(isOk, data) {
  if (data?.ok === false) {
    throw new TelegramError(refusals[data.error_code] || "PROVIDER_REJECTED");
  }
  if (!isOk || data?.ok !== true) {
    throw new TelegramError("RESPONSE_INVALID", true);
  }
  return data.result;
}
