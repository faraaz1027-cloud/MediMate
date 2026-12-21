// Account: change the name of the open patient, or add another patient.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { TIME_ZONE } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { NAME_MAX_LENGTH } from "./limits.js";

export default function PatientNames({ api, patient, onSaved }) {
  const showMessage = useMessage();
  const isOwner = patient?.role === "owner";
  // Which form is open: "rename", "add" or nothing.
  const [openForm, setOpenForm] = useState("");
  const saving = useSave(api);

  async function finish(message) {
    setOpenForm("");
    showMessage(message);
    await onSaved();
  }

  async function renamePatient(displayName) {
    const saved = await saving.save("PATCH", `/patients/${patient.id}`, {
      displayName,
      timezone: patient.timezone,
      expectedRevision: patient.revision,
    });
    if (saved) await finish("Name saved.");
    return saved;
  }

  async function addPatient(displayName) {
    const saved = await saving.save("POST", "/patients", {
      displayName,
      timezone: TIME_ZONE,
    });
    if (saved) {
      await finish(`${displayName} was added. Choose the patient in the menu.`);
    }
    return saved;
  }

  return (
    <section className="card" aria-label="Patient">
      <div>
        <h2 className="section-title">Patient</h2>
        <p className="text">
          {patient
            ? `${patient.displayName}. ${isOwner ? "You are the owner." : "You are a caregiver."}`
            : "You have no patient yet."}
        </p>
      </div>
      {!openForm && (
        <div className="button-row">
          {isOwner && (
            <Button onClick={() => setOpenForm("rename")}>Change name</Button>
          )}
          <Button icon="plus" onClick={() => setOpenForm("add")}>
            Add another patient
          </Button>
        </div>
      )}
      {openForm === "rename" && (
        <NameForm
          label="Patient name"
          firstName={patient.displayName}
          saving={saving}
          onSave={renamePatient}
          onCancel={() => setOpenForm("")}
        />
      )}
      {openForm === "add" && (
        <NameForm
          label="New patient name"
          firstName=""
          saving={saving}
          onSave={addPatient}
          onCancel={() => setOpenForm("")}
        />
      )}
    </section>
  );
}

function NameForm({ label, firstName, saving, onSave, onCancel }) {
  const [name, setName] = useState(firstName);
  const { isSaving, error, getFailure } = saving;

  async function submit() {
    const saved = await onSave(name);
    return saved ? undefined : getFailure();
  }

  return (
    <ValidatedForm className="form" onSubmit={submit}>
      <Field label={label}>
        <input
          name="displayName"
          required
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Save
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </ValidatedForm>
  );
}
