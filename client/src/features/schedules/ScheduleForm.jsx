// A2: make a schedule, or plan the rest of one that exists.
// The person fills in the form, checks the plan, and then confirms it.
// The prescription stays visible beside the form.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { TIME_ZONE, toUtc } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import ChooseMedicine from "./ChooseMedicine.jsx";
import DoseTimes from "./DoseTimes.jsx";
import PrescriptionSummary from "./PrescriptionSummary.jsx";
import SchedulePreview from "./SchedulePreview.jsx";

const MINUTES_PER_HOUR = 60;
const emptyMoment = { date: "", time: "" };

// `saved` is { schedule, version } when an existing schedule is changed.
export default function ScheduleForm({
  api,
  patientId,
  can = {},
  prescriptionId = "",
  saved = null,
  onCancel,
  onSaved,
}) {
  const base = `/patients/${patientId}`;
  const version = saved?.version;
  const oldSource = version?.sourceSnapshot;
  const showMessage = useMessage();
  const { save, isSaving, error, getFailure, clearError } = useSave(api);

  const [chosenPrescriptionId, setChosenPrescriptionId] = useState(
    oldSource?.prescriptionId || prescriptionId,
  );
  const [chosenLineId, setChosenLineId] = useState("");
  const [chosenCabinetId, setChosenCabinetId] = useState("");
  const [timingMode, setTimingMode] = useState(
    version?.timingMode || "fixed_times",
  );
  const [times, setTimes] = useState(() => getOldTimes(version));
  const [hours, setHours] = useState(
    version?.intervalMinutes ? version.intervalMinutes / MINUTES_PER_HOUR : "",
  );
  const [start, setStart] = useState(emptyMoment);
  const [end, setEnd] = useState(emptyMoment);
  const [isChecked, setIsChecked] = useState(false);
  const [preview, setPreview] = useState(null);

  const prescriptions = useLoad(
    api,
    `${base}/prescriptions?status=active&limit=100`,
  );
  const cabinet = useLoad(api, `${base}/cabinet-items?status=active&limit=100`);
  const prescription = useLoad(
    api,
    chosenPrescriptionId
      ? `${base}/prescriptions/${chosenPrescriptionId}`
      : null,
  );

  const lines = prescription.data?.currentVersion?.instructions || [];
  const line = findLine(lines, chosenLineId, oldSource);
  // The medicine is already known when the prescription is linked to it.
  const knownCabinetId = saved?.schedule.cabinetItemId || line?.cabinetItemId;
  const cabinetItemId = knownCabinetId || chosenCabinetId;

  // The tick is about exactly what is on the screen. Any change removes it.
  function change(setValue) {
    return (value) => {
      setValue(value);
      setIsChecked(false);
    };
  }

  async function showPreview() {
    const startAtUTC = toUtc(start);
    const timing =
      timingMode === "fixed_times"
        ? { localTimes: [...new Set(times)] }
        : {
            intervalMinutes: Math.round(Number(hours) * MINUTES_PER_HOUR),
            // The first dose is at the start of the course.
            anchorAtUTC: startAtUTC,
          };
    const answer = await save("POST", base + "/schedule-previews", {
      prescriptionInstructionId: line.id,
      cabinetItemId,
      doseQuantity: line.doseQuantity,
      doseUnit: line.doseUnit,
      timezone: TIME_ZONE,
      timingMode,
      ...timing,
      effectiveFromUTC: startAtUTC,
      endAtUTC: toUtc(end),
      reviewedAgainstSource: isChecked,
      ...(saved && {
        scheduleId: saved.schedule.id,
        expectedRevision: saved.schedule.revision,
      }),
    });
    if (!answer) return getFailure();
    setPreview(answer);
    return undefined;
  }

  async function confirm() {
    const path = saved
      ? `${base}/schedules/${saved.schedule.id}/versions`
      : `${base}/schedules`;
    const answer = await save("POST", path, {
      previewToken: preview.previewToken,
      confirmed: true,
      ...(saved && { expectedRevision: saved.schedule.revision }),
    });
    if (!answer) return;
    showMessage("Schedule saved.");
    if (onSaved) onSaved();
    else {
      window.location.hash = pageLink(
        "prescriptions",
        "schedules",
        answer.schedule.id,
      );
    }
  }

  if (prescriptions.isLoading) return <LoadingRows label="Loading" />;
  if (prescriptions.error) {
    return (
      <LoadError error={prescriptions.error} onRetry={prescriptions.reload} />
    );
  }

  const confirmed = prescriptions.data.filter((one) => one.currentVersionId);
  const title = saved ? "Change the schedule" : "Make a schedule";
  const isGeneralError = error && error.fields?.length === 0;

  return (
    <div className="stack">
      {!saved && (
        <a className="text-link" href={pageLink("prescriptions", "schedules")}>
          <Icon name="chevron-left" size={18} />
          Schedules
        </a>
      )}
      <h2 className="page-title">{title}</h2>
      {confirmed.length === 0 && <NoPrescription />}
      {confirmed.length > 0 && preview && (
        <SchedulePreview
          preview={preview}
          medicineName={line.medicineText}
          error={error}
          isSaving={isSaving}
          onConfirm={confirm}
          onBack={() => {
            clearError();
            setPreview(null);
          }}
        />
      )}
      {confirmed.length > 0 && !preview && (
        <div className="form-and-side">
          <ValidatedForm className="form" onSubmit={showPreview}>
            <ChooseMedicine
              prescriptions={confirmed}
              prescriptionId={chosenPrescriptionId}
              onChoosePrescription={(id) => {
                change(setChosenPrescriptionId)(id);
                setChosenLineId("");
              }}
              prescription={prescription}
              lines={lines}
              line={line}
              onChooseLine={change(setChosenLineId)}
              needsCabinetItem={Boolean(line) && !knownCabinetId}
              cabinet={cabinet}
              cabinetItemId={chosenCabinetId}
              onChooseCabinetItem={change(setChosenCabinetId)}
              addToCabinet={
                can.addToCabinet
                  ? {
                      api,
                      patientId,
                      onAdded: (medicine) => {
                        change(setChosenCabinetId)(medicine.id);
                        cabinet.reload();
                      },
                    }
                  : null
              }
            />

            <section className="card" aria-label="Times">
              <h3 className="section-title">Times, in Bangladesh time</h3>
              <DoseTimes
                timingMode={timingMode}
                onChangeMode={change(setTimingMode)}
                times={times}
                onChangeTimes={change(setTimes)}
                hours={hours}
                onChangeHours={change(setHours)}
              />
              <DateTimeFields
                label="Start"
                name="effectiveFromUTC"
                value={start}
                onChange={change(setStart)}
              />
              <DateTimeFields
                label="End"
                name="endAtUTC"
                value={end}
                onChange={change(setEnd)}
                hint="There are no doses at or after the end. A course can be at most 90 days."
              />
            </section>

            <CheckField checked={isChecked} onChange={setIsChecked}>
              The medicine, amount, times and dates match my prescription
            </CheckField>
            {isGeneralError && <Notice>{error.message}</Notice>}
            <div className="button-row">
              <Button
                kind="go"
                type="submit"
                isBusy={isSaving}
                disabled={!isChecked || !line}
              >
                See the plan
              </Button>
              {onCancel && <Button onClick={onCancel}>Cancel</Button>}
            </div>
          </ValidatedForm>
          <PrescriptionSummary line={line} isLoading={prescription.isLoading} />
        </div>
      )}
    </div>
  );
}

function NoPrescription() {
  return (
    <div className="empty">
      <p>
        A schedule is made from a confirmed prescription. Confirm one first.
      </p>
      <a
        className="button button-go"
        href={pageLink("prescriptions", "prescriptions")}
      >
        Go to prescriptions
      </a>
    </div>
  );
}

// Clock times of another place would be wrong here, so those start empty.
function getOldTimes(version) {
  const isUsable =
    version?.timingMode === "fixed_times" && version.timezone === TIME_ZONE;
  return isUsable ? version.localTimes : [""];
}

// The line that the person chose. Otherwise the line that the schedule already
// uses, or the only one there is.
function findLine(lines, chosenId, oldSource) {
  const chosen = lines.find((line) => line.id === chosenId);
  if (chosen) return chosen;
  const old =
    oldSource &&
    (lines.find((line) => line.id === oldSource.instructionId) ||
      lines.find((line) => line.medicineText === oldSource.medicineText));
  return old || (lines.length === 1 ? lines[0] : null);
}
