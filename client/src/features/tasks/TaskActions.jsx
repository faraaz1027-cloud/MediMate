// C1: the next step of a task. Only buttons that this person can use are shown.
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";

export default function TaskActions({
  api,
  path,
  task,
  canManage,
  canDo,
  isAssignee,
  onChanged,
}) {
  const { save, isSaving, error } = useSave(api);
  const { status } = task;
  const isAutomatic = Boolean(task.followupId);
  const isActive = status === "open" || status === "accepted";

  const canAccept = canDo && status === "open";
  const canFinish = canDo && status === "accepted";
  const canReopen = canManage && status === "completed" && !isAutomatic;
  const canMarkAsSeen = isAssignee && isActive && !task.acknowledgedAt;

  async function change(address, fields, message) {
    const saved = await save("POST", path + address, {
      ...fields,
      expectedRevision: task.revision,
    });
    if (saved) onChanged(message);
  }
  const move = (action, message) => change("/transitions", { action }, message);

  return (
    <>
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        {task.missedDose && (
          <a
            className="button button-go"
            href={pageLink("today", "missed-doses", task.followupId)}
          >
            Open the missed dose
          </a>
        )}
        {canAccept && (
          <Button
            // The main button of an automatic task opens the missed dose.
            kind={isAutomatic ? "secondary" : "go"}
            isBusy={isSaving}
            onClick={() => move("accept", "Task accepted.")}
          >
            Accept task
          </Button>
        )}
        {canFinish && (
          <Button
            kind={isAutomatic ? "secondary" : "save"}
            icon="check"
            isBusy={isSaving}
            onClick={() => move("complete", "Task done.")}
          >
            Mark as done
          </Button>
        )}
        {canReopen && (
          <Button
            isBusy={isSaving}
            onClick={() => move("reopen", "Task opened again.")}
          >
            Open again
          </Button>
        )}
        {canMarkAsSeen && (
          <Button
            isBusy={isSaving}
            onClick={() => change("/acknowledgements", {}, "Marked as seen.")}
          >
            I have seen this
          </Button>
        )}
      </div>
    </>
  );
}
