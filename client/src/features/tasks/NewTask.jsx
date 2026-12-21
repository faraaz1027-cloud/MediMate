// C1: add a task for yourself or for someone in the care team.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Icon from "../../shared/Icon.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";
import TaskForm from "./TaskForm.jsx";

const listLink = pageLink("care-team", "tasks");

export default function NewTask({ api, base, userId }) {
  const saving = useSave(api);
  const showMessage = useMessage();
  // Goes up after a save, so that the next task starts with an empty form.
  const [savedTasks, setSavedTasks] = useState(0);

  async function createTask({ handoverNote, description, dueAtUTC, ...task }) {
    const saved = await saving.save("POST", base + "/tasks", {
      ...task,
      // The server does not accept empty optional fields for a new task.
      ...(description && { description }),
      ...(dueAtUTC && { dueAtUTC }),
      ...(handoverNote && { handoverNote }),
    });
    if (!saved) return null;
    showMessage("Task saved.");
    setSavedTasks(savedTasks + 1);
    window.location.hash = listLink;
    return saved;
  }

  return (
    <div className="stack">
      <a className="text-link" href={listLink}>
        <Icon name="chevron-left" size={18} />
        Tasks
      </a>
      <h2 className="page-title">New task</h2>
      <PageColumns side={<AboutTasks />}>
        <TaskForm
          key={savedTasks}
          api={api}
          base={base}
          userId={userId}
          saving={saving}
          onSave={createTask}
          onCancel={() => {
            window.location.hash = listLink;
          }}
        />
      </PageColumns>
    </div>
  );
}

function AboutTasks() {
  return (
    <section className="card" aria-label="How tasks work">
      <h3 className="section-title">How tasks work</h3>
      <ul className="plain-list">
        <li>The person you choose sees the task under Tasks.</li>
        <li>
          With Telegram connected, they also get a short message. It never names
          a patient or a medicine.
        </li>
        <li>They accept the task, and mark it done when it is finished.</li>
        <li>Notes and every change stay in the history of the task.</li>
      </ul>
    </section>
  );
}
