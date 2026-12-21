// C3: the form behind "Set up" and "Change".
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";

// The server checks the same limits in server/features/missed-doses/rules.js.
const DELAY_MIN_MINUTES = 10;
const DELAY_MAX_MINUTES = 1440; // 24 hours

export default function FollowUpSettingsForm({
  api,
  path,
  settings,
  caregivers,
  onCancel,
  onSaved,
}) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const [isOn, setIsOn] = useState(settings.enabled);
  const [delay, setDelay] = useState(settings.delayMinutes);
  const [caregiverId, setCaregiverId] = useState(
    settings.caregiverUserId || "",
  );
  const [isAgreed, setIsAgreed] = useState(false);

  async function saveSettings() {
    const saved = await save("PUT", path, {
      expectedRevision: settings.revision,
      enabled: isOn,
      delayMinutes: Number(delay),
      caregiverUserId: caregiverId || null,
      ...(isOn && { consent: isAgreed }),
    });
    if (!saved) return getFailure();
    onSaved();
    return undefined;
  }

  return (
    <section className="card" aria-label="Missed dose settings">
      <h2 className="section-title">When a dose is missed</h2>
      <ValidatedForm className="form" onSubmit={saveSettings}>
        <CheckField checked={isOn} onChange={setIsOn}>
          Ask a caregiver to check
        </CheckField>
        {isOn && caregivers.length === 0 && (
          <Notice tone="warning">
            Nobody can be chosen yet. Open Account and give a caregiver the
            rights to view and record doses, and to view and edit tasks.
          </Notice>
        )}
        {isOn && caregivers.length > 0 && (
          <>
            <Field label="Who checks?">
              <select
                name="caregiverUserId"
                required
                value={caregiverId}
                onChange={(event) => setCaregiverId(event.target.value)}
              >
                <option value="">Choose</option>
                {caregivers.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.displayName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Minutes to wait after the dose time">
              <input
                type="number"
                name="delayMinutes"
                required
                min={DELAY_MIN_MINUTES}
                max={DELAY_MAX_MINUTES}
                value={delay}
                onChange={(event) => setDelay(event.target.value)}
              />
            </Field>
            <CheckField checked={isAgreed} onChange={setIsAgreed}>
              I agree that this caregiver gets a task and a short Telegram
              message. The message never names the patient or a medicine.
            </CheckField>
          </>
        )}
        {error && <Notice>{error.message}</Notice>}
        <div className="button-row">
          <Button
            kind="save"
            icon="check"
            type="submit"
            isBusy={isSaving}
            disabled={isOn && !isAgreed}
          >
            Save settings
          </Button>
          <Button disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </ValidatedForm>
    </section>
  );
}
