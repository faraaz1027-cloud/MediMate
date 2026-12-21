// A1, step 1: choose a photo and read the medicines from it.
import { useEffect, useRef, useState } from "react";
import Button from "../../shared/Button.jsx";
import Icon from "../../shared/Icon.jsx";
import Notice from "../../shared/Notice.jsx";
import { completeLine } from "./medicineLines.js";
import { numberAgainst, parsePrescriptionText } from "./prescriptionOcr.js";
import { readPrescriptionImage } from "./readImage.js";

// `previousLines` are the medicines of the confirmed version, if there is one.
// `onRead` receives { lines, source, file, notice }. `lines` can be empty.
export default function UploadImage({ previousLines, onRead }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const reading = useRef(null);

  // Stop reading when the person leaves this page.
  useEffect(() => () => reading.current?.abort(), []);

  async function read(file) {
    if (!file) return;
    const controller = new AbortController();
    reading.current = controller;
    setError("");
    setProgress(0);
    try {
      const { source, problem } = await readPrescriptionImage(file, {
        onProgress: setProgress,
        signal: controller.signal,
      });
      const found = parsePrescriptionText(source.ocrText);
      const lines = numberAgainst(found, previousLines).map(completeLine);
      onRead({
        lines,
        source,
        file,
        notice: describeResult(lines.length, problem),
      });
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem.message);
    } finally {
      if (reading.current === controller) setProgress(null);
    }
  }

  function cancel() {
    reading.current.abort();
    reading.current = null;
    setProgress(null);
  }

  if (progress !== null) {
    return (
      <div className="upload-progress">
        <p className="text" role="status">
          Reading the photo. {progress}%
        </p>
        <progress max="100" value={progress} aria-hidden="true" />
        <Button onClick={cancel}>Cancel</Button>
      </div>
    );
  }
  return (
    <>
      <label className="upload-box">
        <Icon name="image" size={28} />
        <strong>Choose a photo of the prescription</strong>
        <span className="small">
          Printed English text, PNG or JPEG. The photo stays on this device.
        </span>
        <input
          type="file"
          aria-label="Photo of the prescription"
          accept="image/png,image/jpeg"
          onChange={(event) => read(event.target.files[0])}
        />
      </label>
      {error && <Notice>{error}</Notice>}
    </>
  );
}

function describeResult(count, problem) {
  if (count > 0) {
    return {
      tone: "info",
      title: `${count} ${count === 1 ? "medicine" : "medicines"} found`,
      text: "Compare each one with your prescription. The reader can make mistakes.",
    };
  }
  const reason = problem || "No line has a medicine name and a strength.";
  return {
    tone: "warning",
    title: "No medicines found",
    text: `${reason} Type the details below.`,
  };
}
