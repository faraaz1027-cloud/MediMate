// A4: ask someone in the care team to collect the medicines of a refill list.
import Button from "../../shared/Button.jsx";
import Field from "../../shared/Field.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";

export default function AssignCollection({
  api,
  base,
  list,
  onCancel,
  onAssigned,
}) {
  const people = useLoad(api, base + "/task-assignees");
  const preferred = useLoad(api, base + "/pharmacy-preferences");
  const { save, isSaving, error } = useSave(api);
  const showMessage = useMessage();

  // Old details may be wrong, so the server does not accept them for a task.
  const pharmacy = preferred.data?.stale ? null : preferred.data;

  async function assign(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const isPharmacyChosen = fields.get("place") === "preferred";
    const saved = await save(
      "POST",
      `${base}/refill-lists/${list.id}/collection-task`,
      {
        expectedRevision: list.revision,
        assigneeUserId: fields.get("assigneeUserId"),
        ...(isPharmacyChosen && {
          pharmacyPreferenceId: pharmacy.id,
          expectedPharmacyRevision: pharmacy.revision,
        }),
      },
    );
    if (!saved) return;
    showMessage("Task created.");
    onAssigned(saved);
  }

  const loadProblem = people.error || preferred.error;
  if (loadProblem) {
    return (
      <LoadError
        error={loadProblem}
        onRetry={() => {
          people.reload();
          preferred.reload();
        }}
      />
    );
  }
  if (people.isLoading || preferred.isLoading) {
    return <LoadingRows label="Loading people" rows={1} />;
  }
  return (
    <form className="form" onSubmit={assign}>
      <Field label="Who collects it?">
        <select name="assigneeUserId" required defaultValue="">
          <option value="">Choose</option>
          {people.data.map((person) => (
            <option key={person.id} value={person.id}>
              {person.displayName}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Where?">
        <select name="place" defaultValue={pharmacy ? "preferred" : ""}>
          <option value="">Any pharmacy</option>
          {pharmacy && (
            <option value="preferred">{pharmacy.listingSnapshot.name}</option>
          )}
        </select>
      </Field>
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Create task
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
