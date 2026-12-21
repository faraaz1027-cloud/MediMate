// Account: choose what a caregiver may do. `grant` is the saved access, or
// nothing for a new caregiver.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import { areas, findLevel, firstRights } from "./accessLevels.js";

// A code is the ID of an account: 24 letters and digits.
const CODE_PATTERN = "[a-fA-F0-9]{24}";

export default function AccessForm({
  api,
  path,
  grants,
  grant,
  onSaved,
  onCancel,
}) {
  const { save, isSaving, error, getFailure } = useSave(api);
  const [code, setCode] = useState("");
  const [rights, setRights] = useState(grant?.permissions || firstRights);

  // Gives one area another level, and leaves the other areas as they are.
  function changeLevel(area, level) {
    const others = rights.filter((right) => !right.startsWith(area.id + "."));
    setRights([...others, ...area.levels[level].rights]);
  }

  async function saveAccess() {
    // Someone who had access before still has a record. That one opens again.
    const known = grant || grants.find((one) => one.userId === code.trim());
    const saved = known
      ? await save("PATCH", `${path}/${known.id}`, {
          permissions: rights,
          expectedRevision: known.revision,
        })
      : await save("POST", path, { userId: code.trim(), permissions: rights });
    if (!saved) return getFailure();
    onSaved(grant ? "Access changed." : "Access given.");
    return undefined;
  }

  return (
    <ValidatedForm className="form" onSubmit={saveAccess}>
      {grant ? (
        <strong>{grant.caregiverName}</strong>
      ) : (
        <Field
          label="Code of the caregiver"
          hint="They find it on their own Account page, under Help someone else."
        >
          <input
            name="userId"
            required
            pattern={CODE_PATTERN}
            title="The code has 24 letters and digits"
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value.trim())}
          />
        </Field>
      )}
      <div className="field-pair">
        {areas.map((area) => (
          <Field key={area.id} label={area.label}>
            <select
              value={findLevel(area, rights)}
              onChange={(event) =>
                changeLevel(area, Number(event.target.value))
              }
            >
              {area.levels.map((level, index) => (
                <option key={level.label} value={index}>
                  {level.label}
                </option>
              ))}
            </select>
          </Field>
        ))}
      </div>
      <p className="small">
        To check missed doses, someone needs the highest level for doses and for
        tasks.
      </p>
      {rights.length === 0 && (
        <Notice tone="warning">
          Choose at least one area, or remove the access instead.
        </Notice>
      )}
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button
          kind="save"
          icon="check"
          type="submit"
          isBusy={isSaving}
          disabled={rights.length === 0}
        >
          {grant ? "Save access" : "Give access"}
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </ValidatedForm>
  );
}
