// Account: change your own name, and find the code that you give to a patient's
// owner when you want to help.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { NAME_MAX_LENGTH } from "./limits.js";

export default function ProfileForm({ api, user, onSaved }) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const showMessage = useMessage();
  const [name, setName] = useState(user.displayName);

  async function saveName() {
    const saved = await save("PATCH", "/me", {
      displayName: name,
      expectedRevision: user.revision,
    });
    if (!saved) return getFailure();
    showMessage("Name saved.");
    await onSaved();
    return undefined;
  }

  async function copyCode() {
    await navigator.clipboard.writeText(user.id);
    showMessage("Code copied.");
  }

  return (
    <section className="card" aria-label="Your profile">
      <h2 className="section-title">Your profile</h2>
      <ValidatedForm className="form" onSubmit={saveName}>
        <Field label="Your name" hint={user.email}>
          <input
            name="displayName"
            required
            maxLength={NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        {error && <Notice>{error.message}</Notice>}
        <div>
          <Button
            kind="save"
            icon="check"
            type="submit"
            isBusy={isSaving}
            disabled={name === user.displayName}
          >
            Save name
          </Button>
        </div>
      </ValidatedForm>
      <div className="form-below-line">
        <h3 className="section-title">Help someone else</h3>
        <p className="small">
          Give this code to the patient’s owner. They use it to give you access.
        </p>
        <div className="button-row">
          <code className="code">{user.id}</code>
          <Button kind="quiet" onClick={copyCode}>
            Copy code
          </Button>
        </div>
      </div>
    </section>
  );
}
