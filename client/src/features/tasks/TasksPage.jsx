// C1 Care team tasks. Owner: Sahir.
// Shows one of three screens, depending on the web address:
//   #/care-team/tasks        all tasks
//   #/care-team/tasks/new    add a task
//   #/care-team/tasks/{id}   one task
import NewTask from "./NewTask.jsx";
import TaskDetails from "./TaskDetails.jsx";
import TaskList from "./TaskList.jsx";

export default function TasksPage({
  api,
  patientId,
  userId,
  permissions,
  isOwner,
  detail,
}) {
  const base = `/patients/${patientId}`;
  const canRead = permissions.includes("task.read");
  const canEdit = permissions.includes("task.write");

  if (!canRead && !canEdit) {
    return <p className="text">You cannot view the tasks of this patient.</p>;
  }
  // Someone may be allowed to add tasks without seeing the list.
  if (canEdit && (detail === "new" || !canRead)) {
    return <NewTask api={api} base={base} userId={userId} />;
  }
  if (detail && detail !== "new") {
    return (
      <TaskDetails
        key={detail}
        api={api}
        base={base}
        taskId={detail}
        userId={userId}
        canEdit={canEdit}
        isOwner={isOwner}
      />
    );
  }
  return <TaskList api={api} base={base} canEdit={canEdit} />;
}
