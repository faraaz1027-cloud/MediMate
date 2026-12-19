// Reads public medicine information from other websites: RxNorm and openFDA.
//
// These are free, so the app is polite. It asks one question at a time with a
// short pause between them, and remembers the answers for half a day. An answer
// that is too slow, too large or not understood counts as "not available".

const ANSWER_KEPT_MS = 12 * 60 * 60000;

// `options` has the limits of one website, and:
//   createError()             the error for every kind of problem
//   acceptsStatus(response)   which answers may be read
//   readAnswer(body, status)  returns the useful part, or throws
export function createWebReader(options) {
  const { fetchImpl, clock, timeoutMs, spacingMs, createError } = options;
  const { waitingMax, answersMax, bytesMax } = options;
  const { dailyLimit = Infinity, pauseWhenBusyMs = 0 } = options;
  const { acceptsStatus = (response) => response.ok } = options;
  const { readAnswer = (body) => body } = options;

  const savedAnswers = new Map(); // address -> { answer, expiresAt }
  const runningReads = new Map(); // address -> the promise of its answer
  let lastInLine = Promise.resolve();
  let lastStart = 0;
  let pausedUntil = 0;
  let today = "";
  let readsToday = 0;

  // Returns { value, retrievedAt }. `checkBody` may refuse an answer, so that a
  // wrong one is not remembered.
  function read(url, { mustBeFresh = false, checkBody = () => true } = {}) {
    const saved = savedAnswers.get(url);
    if (!mustBeFresh && saved?.expiresAt > clock()) {
      return Promise.resolve(saved.answer);
    }
    // Two people with the same question get the same answer.
    if (runningReads.has(url)) return runningReads.get(url);
    if (runningReads.size >= waitingMax || clock() < pausedUntil) {
      return Promise.reject(createError());
    }

    const joinedAt = clock();
    const job = lastInLine.then(async () => {
      await waitForTurn(joinedAt);
      const answer = await load(url, checkBody);
      saveAnswer(url, answer);
      return answer;
    });
    // The next one in line also gets its turn when this one fails.
    lastInLine = job.catch(() => {});
    const tracked = job.finally(() => runningReads.delete(url));
    runningReads.set(url, tracked);
    return tracked;
  }

  async function waitForTurn(joinedAt) {
    const wait = lastStart + spacingMs - clock();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

    const day = new Date(clock()).toISOString().slice(0, 10);
    if (day !== today) {
      today = day;
      readsToday = 0;
    }
    const isTooLate = clock() - joinedAt > timeoutMs;
    if (isTooLate || readsToday >= dailyLimit || clock() < pausedUntil) {
      throw createError();
    }
    readsToday += 1;
    lastStart = clock();
  }

  async function load(url, checkBody) {
    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
        headers: { Accept: "application/json" },
      });
      if (response.status === 429) pausedUntil = clock() + pauseWhenBusyMs;
      if (!acceptsStatus(response)) throw createError();

      const body = JSON.parse(await readText(response.body));
      const isObject = body && typeof body === "object" && !Array.isArray(body);
      if (!isObject || !checkBody(body)) throw createError();
      const value = readAnswer(body, response.status);
      return { value, retrievedAt: new Date(clock()).toISOString() };
    } catch {
      // The reason is not interesting for a person. They can only try again.
      throw createError();
    }
  }

  // Stops reading at the limit, so a huge answer cannot fill the memory.
  async function readText(body) {
    const chunks = [];
    let size = 0;
    for await (const chunk of body) {
      size += chunk.byteLength;
      if (size > bytesMax) throw createError();
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }

  function saveAnswer(url, answer) {
    if (savedAnswers.size >= answersMax) {
      const oldestUrl = savedAnswers.keys().next().value;
      savedAnswers.delete(oldestUrl);
    }
    savedAnswers.set(url, { answer, expiresAt: clock() + ANSWER_KEPT_MS });
  }

  return read;
}
