// A1: the steps of a saved draft. Step 2 changes the details and step 3
// confirms them. The web address decides which step is open.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Notice from "../../shared/Notice.jsx";
import ShowMore from "../../shared/ShowMore.jsx";
import Steps from "../../shared/Steps.jsx";
import { useMessage } from "../../shared/message.js";
import ConfirmDetails from "./ConfirmDetails.jsx";
import DetailsForm from "./DetailsForm.jsx";
import MedicineLines from "./MedicineLines.jsx";
import UploadImage from "./UploadImage.jsx";
import { completeLine } from "./medicineLines.js";
import { stepNames } from "./steps.js";

export default function DraftSteps({
  api,
  patientId,
  can,
  record,
  isConfirming,
  onChanged,
  onReload,
}) {
  const showMessage = useMessage();
  const { prescription, draftVersion, currentVersion } = record;
  // Set when a new photo is read. Its medicines replace the ones in the form.
  const [newStart, setNewStart] = useState(null);
  const detailsLink = pageLink(
    "prescriptions",
    "prescriptions",
    prescription.id,
  );

  function showSavedDetails(saved, isContinuing) {
    onChanged((old) => ({ ...old, ...saved }));
    setNewStart(null);
    if (isContinuing) window.location.hash = detailsLink + "/confirm";
    else showMessage("Draft saved.");
  }

  function showConfirmed(saved) {
    onChanged({ ...saved, draftVersion: null });
    showMessage("Prescription confirmed.");
    window.location.hash = detailsLink;
  }

  // A person who may confirm, but not edit, goes straight to step 3.
  const isLastStep = can.confirm && (isConfirming || !can.edit);
  const savedStart = {
    lines: draftVersion.instructions.map(completeLine),
    source: draftVersion.source,
  };
  const start = newStart || savedStart;

  function showPhoto(found) {
    // When nothing was found, keep the medicines that are already there.
    const lines = found.lines.length > 0 ? found.lines : savedStart.lines;
    setNewStart({ ...found, lines });
  }

  if (!can.edit && !can.confirm) {
    return (
      <section className="card" aria-label="Draft">
        <h3 className="section-title">Waiting to be confirmed</h3>
        <MedicineLines lines={draftVersion.instructions} />
      </section>
    );
  }
  return (
    <>
      <Steps names={stepNames} current={isLastStep ? 3 : 2} />
      {currentVersion && (
        <Notice tone="info">
          The confirmed version below stays in use until you confirm this draft.
        </Notice>
      )}
      {isLastStep ? (
        <ConfirmDetails
          key={draftVersion.revision}
          api={api}
          patientId={patientId}
          record={record}
          detailsLink={can.edit ? detailsLink : ""}
          onConfirmed={showConfirmed}
          onReload={onReload}
        />
      ) : (
        <>
          <ShowMore label="Read a new photo" openLabel="Close">
            <div className="card narrow">
              <p className="small">
                Medicines from the photo replace the ones below.
              </p>
              <UploadImage
                previousLines={currentVersion?.instructions || []}
                onRead={showPhoto}
              />
            </div>
          </ShowMore>
          <DetailsForm
            key={`${draftVersion.revision} ${newStart?.source.sha256}`}
            api={api}
            patientId={patientId}
            can={can}
            start={start}
            record={record}
            onSaved={showSavedDetails}
            onReload={onReload}
          />
        </>
      )}
    </>
  );
}
