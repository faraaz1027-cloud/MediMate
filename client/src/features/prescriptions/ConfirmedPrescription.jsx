// A1: the confirmed version, with the next step: make a schedule.
// A confirmed version never changes. "Change" makes a new draft from it.
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useSave } from "../../shared/useSave.js";
import MedicineLines from "./MedicineLines.jsx";
import { toRequestLine } from "./medicineLines.js";

export default function ConfirmedPrescription({
  api,
  path,
  can,
  record,
  onChanged,
}) {
  const { prescription, currentVersion, draftVersion } = record;
  const { save, isSaving, error } = useSave(api);
  const isActive = prescription.status === "active";

  async function startChange() {
    const saved = await save("POST", path + "/versions", {
      expectedRevision: prescription.revision,
      previousVersionId: currentVersion.id,
      instructions: currentVersion.instructions.map(toRequestLine),
      ...(currentVersion.source && { source: currentVersion.source }),
    });
    if (saved) onChanged((old) => ({ ...old, ...saved }));
  }

  return (
    <section className="card" aria-label="Confirmed prescription">
      <div>
        <h3 className="section-title">
          Confirmed version {currentVersion.versionNumber}
        </h3>
        <p className="small">
          Confirmed {formatDateTime(currentVersion.confirmedAt)}
        </p>
      </div>
      <MedicineLines lines={currentVersion.instructions} />
      {error && <Notice>{error.message}</Notice>}
      {isActive && !draftVersion && (
        <div className="button-row">
          {can.makeSchedule && (
            <a
              className="button button-go"
              href={pageLink(
                "prescriptions",
                "schedules",
                "new",
                prescription.id,
              )}
            >
              Make a schedule
            </a>
          )}
          {can.edit && (
            <Button isBusy={isSaving} onClick={startChange}>
              Change
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
