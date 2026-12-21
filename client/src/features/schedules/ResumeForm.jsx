// A2: start a paused schedule again from a chosen time.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime, toUtc } from "../../shared/dates.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";

export default function ResumeForm({ api, path, saved, onResumed }) {
  const { schedule, version } = saved;
  const { save, isSaving, error, getFailure } = useSave(api);
  const [moment, setMoment] = useState({ date: "", time: "" });
  const isGeneralError = error && error.fields?.length === 0;

  async function resume() {
    const answer = await save("POST", path + "/resume", {
      expectedRevision: schedule.revision,
      effectiveFromUTC: toUtc(moment),
    });
    if (!answer) return getFailure();
    onResumed();
    return undefined;
  }

  return (
    <section className="card" aria-label="Resume">
      <h3 className="section-title">Resume</h3>
      <ValidatedForm className="form" onSubmit={resume}>
        <DateTimeFields
          label="Resume"
          name="effectiveFromUTC"
          value={moment}
          onChange={setMoment}
          hint={`The course ends ${formatDateTime(version.endAtUTC)}. Missed doses are not added back.`}
        />
        {isGeneralError && <Notice>{error.message}</Notice>}
        <div>
          <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
            Resume schedule
          </Button>
        </div>
      </ValidatedForm>
    </section>
  );
}
