// A1: reads the text from a photo of a printed prescription.
// Everything happens in the browser. The image never goes to the server; only
// its name, size and the text that was found are saved with the prescription.
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MIN_SIDE = 32;
const MAX_SIDE = 10000;
const MAX_PIXELS = 20000000;
const MAX_TEXT_LENGTH = 30000;
const TIME_LIMIT_MS = 60000;

// The first bytes of a file show what it really is, whatever its name says.
const firstBytes = {
  "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
  "image/jpeg": [255, 216, 255],
};

// Returns { source, problem }. `source` is saved with the prescription.
// `problem` is a message when no text could be read.
// Throws an error when the file itself cannot be used, or after a cancel.
export async function readPrescriptionImage(file, { onProgress, signal }) {
  const data = await file.arrayBuffer();
  await checkImage(file, new Uint8Array(data));
  const source = {
    fileName: file.name.slice(0, 200),
    mimeType: file.type,
    sizeBytes: file.size,
    sha256: await createFingerprint(data),
    ocrText: "",
    ocrStatus: "failed",
  };

  try {
    const { text, confidence } = await readText(file, { onProgress, signal });
    const ocrText = text.slice(0, MAX_TEXT_LENGTH);
    if (!ocrText.trim()) {
      return { source, problem: "No text could be read from this photo." };
    }
    return {
      source: { ...source, ocrText, confidence, ocrStatus: "succeeded" },
    };
  } catch (error) {
    signal.throwIfAborted();
    return { source, problem: error.message || "The photo could not be read." };
  }
}

async function checkImage(file, bytes) {
  const expected = firstBytes[file.type];
  if (!expected || !file.size || file.size > MAX_FILE_BYTES) {
    throw new Error("Choose a PNG or JPEG image of up to 5 MB.");
  }
  if (!expected.every((value, index) => bytes[index] === value)) {
    throw new Error("This file is not a real PNG or JPEG image.");
  }
  const { width, height } = await measureImage(file);
  const isTooSmall = Math.min(width, height) < MIN_SIDE;
  const isTooLarge =
    Math.max(width, height) > MAX_SIDE || width * height > MAX_PIXELS;
  if (isTooSmall || isTooLarge) {
    throw new Error("Choose an image between 32 pixels and 20 megapixels.");
  }
}

async function measureImage(file) {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { width, height };
}

// A short code that is different for every file.
async function createFingerprint(data) {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

async function readText(file, { onProgress, signal }) {
  signal.throwIfAborted();
  let reader = null;
  let timer = null;
  let isFinished = false;

  async function read() {
    // This library is large, so it is only loaded when it is needed.
    const { createWorker } = await import("tesseract.js");
    reader = await createWorker("eng", 1, {
      logger: ({ status, progress }) => {
        if (isFinished || status !== "recognizing text") return;
        onProgress(Math.round((progress || 0) * 100));
      },
      errorHandler: () => {},
    });
    // The person may have cancelled while the library was loading.
    if (isFinished) {
      await reader.terminate();
      return null;
    }
    return (await reader.recognize(file)).data;
  }

  const stop = new Promise((_, reject) => {
    const giveUp = (message) => reject(new Error(message));
    timer = setTimeout(() => giveUp("Reading took too long."), TIME_LIMIT_MS);
    signal.addEventListener("abort", () => giveUp("Reading was cancelled."));
  });

  try {
    return await Promise.race([read(), stop]);
  } finally {
    isFinished = true;
    clearTimeout(timer);
    await reader?.terminate();
  }
}
