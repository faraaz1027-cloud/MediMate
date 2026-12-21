// C1: all tasks. Tasks that people made come first. The tasks that the app
// makes for missed doses have their own group, so they do not hide the others.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import FilterChips from "../../shared/FilterChips.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDate, formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useRefresh } from "../../shared/useRefresh.js";
import { getTaskTitle, statuses } from "./taskText.js";

const TASKS_PER_PAGE = 20;

const statusOptions = [
  { value: "active", label: "To do" },
  { value: "completed", label: "Done" },
];

export default function TaskList({ api, base, canEdit }) {
  const [status, setStatus] = useState("active");
  const [isMine, setIsMine] = useState(false);

  function listPath(source) {
    const query = new URLSearchParams({
      limit: TASKS_PER_PAGE,
      status,
      source,
    });
    if (isMine) query.set("assigneeUserId", "me");
    return `${base}/tasks?${query}`;
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div className="toolbar toolbar-middle">
          <FilterChips
            label="Status"
            options={statusOptions}
            value={status}
            onChange={setStatus}
          />
          <CheckField checked={isMine} onChange={setIsMine}>
            Only my tasks
          </CheckField>
        </div>
        {canEdit && (
          <a
            className="button button-go"
            href={pageLink("care-team", "tasks", "new")}
          >
            <Icon name="plus" />
            New task
          </a>
        )}
      </div>
      <TaskGroup
        api={api}
        path={listPath("person")}
        title="Tasks"
        emptyText={
          status === "active" ? "Nothing to do." : "No finished tasks yet."
        }
      />
      <TaskGroup
        api={api}
        path={listPath("missed-dose")}
        title="Checks for missed doses"
      />
    </div>
  );
}

// A group without `emptyText` is hidden while it has no tasks.
function TaskGroup({ api, path, title, emptyText }) {
  const tasks = useList(api, path);
  useRefresh(tasks.reload, tasks.rows.length > TASKS_PER_PAGE);

  const isEmpty = !tasks.isLoading && !tasks.error && tasks.rows.length === 0;
  if (isEmpty && !emptyText) return null;

  return (
    <section className="stack" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {tasks.isLoading && <LoadingRows label="Loading tasks" rows={2} />}
      {tasks.error && <LoadError error={tasks.error} onRetry={tasks.reload} />}
      {isEmpty && <p className="text">{emptyText}</p>}
      {tasks.rows.length > 0 && (
        <ul className="row-list">
          {tasks.rows.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </ul>
      )}
      {tasks.hasMore && (
        <Button isBusy={tasks.isLoadingMore} onClick={tasks.loadMore}>
          Show more
        </Button>
      )}
    </section>
  );
}

function TaskRow({ task }) {
  const status = statuses[task.status];
  return (
    <li>
      <a href={pageLink("care-team", "tasks", task.id)}>
        <span className="row-text">
          <strong>{getTaskTitle(task)}</strong>
          <span>{describeTask(task)}</span>
        </span>
        <Badge tone={status.tone}>{status.label}</Badge>
        <Icon name="chevron-right" size={18} />
      </a>
    </li>
  );
}

// "For Test Caregiver, due 17 Dec 2026, 8:07 PM". A task for a missed dose shows
// the day of that dose. The time is already in its title.
function describeTask({ assigneeName, dueAtUTC, missedDose }) {
  const parts = [`For ${assigneeName}`];
  if (missedDose) {
    parts.push(`missed on ${formatDate(missedDose.dueAtUTC)}`);
  } else if (dueAtUTC) {
    parts.push(`due ${formatDateTime(dueAtUTC)}`);
  }
  return parts.join(", ");
}
