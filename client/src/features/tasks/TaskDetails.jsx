// C1: one task: what to do, its next step, notes and history.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import TaskActions from "./TaskActions.jsx";
import TaskFacts, { CollectionPlace } from "./TaskFacts.jsx";
import TaskForm from "./TaskForm.jsx";
import TaskHistory from "./TaskHistory.jsx";
import TaskMessage from "./TaskMessage.jsx";
import TaskNotes from "./TaskNotes.jsx";
import { getTaskTitle, statuses } from "./taskText.js";

export default function TaskDetails({
  api,
  base,
  taskId,
  userId,
  canEdit,
  isOwner,
}) {
  const path = `${base}/tasks/${taskId}`;
  const { data: task, error, reload } = useLoad(api, path);
  const editing = useSave(api);
  const showMessage = useMessage();
  const [isEditing, setIsEditing] = useState(false);
  // Goes up after every change, so the message and the history load again.
  const [changes, setChanges] = useState(0);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!task) return <LoadingRows label="Loading task" />;

  const isActive = task.status === "open" || task.status === "accepted";
  const isManager = isOwner || task.createdByUserId === userId;
  const isAssignee = task.assigneeUserId === userId;
  const isParticipant = canEdit && (isManager || isAssignee);
  // The app decides what an automatic task is about and who gets it.
  const isAutomatic = Boolean(task.followupId);
  const canChange = canEdit && isManager && isActive && !isAutomatic;

  function finishChange(message) {
    showMessage(message);
    setChanges((count) => count + 1);
    reload();
  }

  async function saveChanges(fields) {
    const saved = await editing.save("PATCH", path, {
      ...fields,
      expectedRevision: task.revision,
    });
    if (!saved) return null;
    setIsEditing(false);
    finishChange("Task changed.");
    return saved;
  }

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("care-team", "tasks")}>
        <Icon name="chevron-left" size={18} />
        Tasks
      </a>
      <div className="page-head">
        <div className="title-and-badge">
          <h2 className="page-title">{getTaskTitle(task)}</h2>
          <Badge tone={statuses[task.status].tone}>
            {statuses[task.status].label}
          </Badge>
        </div>
        {canChange && !isEditing && (
          <MoreMenu
            label="More actions"
            actions={[
              { label: "Edit task", onSelect: () => setIsEditing(true) },
            ]}
          />
        )}
      </div>

      <PageColumns
        side={
          <>
            <TaskNotes
              api={api}
              path={path}
              userId={userId}
              canEdit={canEdit}
              canAdd={isParticipant}
              onChanged={finishChange}
            />
            <TaskHistory key={changes} api={api} path={path} />
          </>
        }
      >
        {isEditing ? (
          <TaskForm
            api={api}
            base={base}
            userId={userId}
            task={task}
            saving={editing}
            onSave={saveChanges}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
          <section className="card" aria-label="Task">
            <TaskFacts task={task} />
            <TaskMessage
              api={api}
              path={path}
              task={task}
              canSend={isParticipant && isActive}
              changes={changes}
            />
            <TaskActions
              api={api}
              path={path}
              task={task}
              canManage={canEdit && isManager}
              canDo={canEdit && (isOwner || isAssignee)}
              isAssignee={canEdit && isAssignee}
              onChanged={finishChange}
            />
          </section>
        )}
        {task.pharmacySnapshot && (
          <CollectionPlace pharmacy={task.pharmacySnapshot} />
        )}
      </PageColumns>
    </div>
  );
}
