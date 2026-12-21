// B4 Ask: the only file that talks to Groq, the AI service. Owner: Faraaz.
// Set GROQ_API_KEY in server/.env.groq.local. Without it, Ask still works, but
// shows label text only.

const GROQ_ADDRESS = "https://api.groq.com/openai/v1/chat/completions";
// The smaller "openai/gpt-oss-20b" is faster, but mixed up medicines in tests.
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const TIMEOUT_SECONDS = 15;
// Groq limits the text per minute as well as the answers per day.
const SHORT_WAIT_SECONDS = 120;
const ANSWER_TOKENS_MAX = 1600;

export class GroqError extends Error {
  // `reason` is "limit" when today's free answers are used up, "busy" when
  // Groq asks to wait a moment, or "unavailable".
  constructor(reason) {
    super("Groq did not answer: " + reason);
    this.reason = reason;
  }
}

export function createGroq({
  apiKey = process.env.GROQ_API_KEY || "",
  modelName = process.env.GROQ_MODEL || DEFAULT_MODEL,
  fetchImpl = fetch,
} = {}) {
  // Sends one request and returns the reply as an object.
  // `schema` describes the exact fields the reply must have.
  async function askForJson({ instructions, input, schema }) {
    if (!apiKey) throw new GroqError("unavailable");

    let response;
    try {
      response = await fetchImpl(GROQ_ADDRESS, {
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_SECONDS * 1000),
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelName,
          messages: [
            { role: "system", content: instructions },
            { role: "user", content: input },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: "label_answer", strict: true, schema },
          },
          reasoning_effort: "low",
          max_completion_tokens: ANSWER_TOKENS_MAX,
          temperature: 0.2,
        }),
      });
    } catch {
      // No internet, or no answer in time.
      throw new GroqError("unavailable");
    }
    if (response.status === 429) {
      const waitSeconds = Number(response.headers.get("retry-after"));
      const isShort = waitSeconds > 0 && waitSeconds <= SHORT_WAIT_SECONDS;
      throw new GroqError(isShort ? "busy" : "limit");
    }
    // The AI wrote something that does not fit the schema. The checks refuse an
    // empty reply, so the question gets its second try.
    if (response.status === 400) return null;
    if (!response.ok) throw new GroqError("unavailable");

    try {
      const body = await response.json();
      return JSON.parse(body.choices[0].message.content);
    } catch {
      throw new GroqError("unavailable");
    }
  }

  return { isEnabled: Boolean(apiKey), modelName, askForJson };
}
