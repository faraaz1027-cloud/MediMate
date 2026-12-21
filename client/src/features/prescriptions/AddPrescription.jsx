// A1: add a prescription. Step 1 reads a photo, or skips it. Step 2 checks the
// details. Saving creates a draft, and the draft has its own page for step 3.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import Icon from "../../shared/Icon.jsx";
import Steps from "../../shared/Steps.jsx";
import { useMessage } from "../../shared/message.js";
import DetailsForm from "./DetailsForm.jsx";
import UploadImage from "./UploadImage.jsx";
import { createLine } from "./medicineLines.js";
import { stepNames } from "./steps.js";

export default function AddPrescription({ api, patientId, can }) {
  const showMessage = useMessage();
  // What step 1 found: { lines, source, file, notice }. Empty during step 1.
  const [start, setStart] = useState(null);

  function showDetails(found) {
    // When nothing was found, start with one empty medicine.
    const lines = found.lines.length > 0 ? found.lines : [createLine()];
    setStart({ ...found, lines });
  }

  function finish({ prescription }, isContinuing) {
    if (isContinuing && can.read) {
      window.location.hash = pageLink(
        "prescriptions",
        "prescriptions",
        prescription.id,
        "confirm",
      );
      return;
    }
    showMessage("Draft saved. Confirm it when it is complete.");
    window.location.hash = pageLink("prescriptions", "prescriptions");
  }

  return (
    <div className="stack">
      <a
        className="text-link"
        href={pageLink("prescriptions", "prescriptions")}
      >
        <Icon name="chevron-left" size={18} />
        Prescriptions
      </a>
      <h2 className="page-title">Add a prescription</h2>
      <Steps names={stepNames} current={start ? 2 : 1} />

      {start ? (
        <DetailsForm
          api={api}
          patientId={patientId}
          can={can}
          start={start}
          onSaved={finish}
        />
      ) : (
        <PageColumns side={<PhotoTips />}>
          <section className="card" aria-label="Upload">
            <UploadImage previousLines={[]} onRead={showDetails} />
            <p className="small">
              No photo?{" "}
              <Button kind="quiet" onClick={() => showDetails({ lines: [] })}>
                Type it myself
              </Button>
            </p>
          </section>
        </PageColumns>
      )}
    </div>
  );
}

function PhotoTips() {
  return (
    <section className="card" aria-label="Tips for the photo">
      <h3 className="section-title">Tips for the photo</h3>
      <ul className="plain-list">
        <li>Use a sharp photo of a printed prescription, in good light.</li>
        <li>
          Handwriting and Bangla text cannot be read. Type those medicines
          yourself.
        </li>
        <li>You check every medicine before anything is saved.</li>
      </ul>
    </section>
  );
}
