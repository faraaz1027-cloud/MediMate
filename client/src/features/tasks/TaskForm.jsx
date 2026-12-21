// C1: the form for a new task and for changing one. `task` is the saved task,
// or nothing for a new one. `onSave` gets the fields that the server needs.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import DateTimeFields from "../../shared/DateTimeFields.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { fromUtc, toUtc } from "../../shared/dates.js";
import { useLoad } from "../../shared/useLoad.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";
import {
  DESCRIPTION_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from "./limits.js";

const noTime = { date: "", time: "" };

export default function TaskForm({
  api,
  base,
  userId,
  task,
  saving,
  onSave,
  onCancel,
}) {
  const people = useLoad(api, base + "/task-assignees");
  const { isSaving, error, getFailure } = saving;
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(task?.description || "");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeUserId || userId);
  const [type, setType] = useState("general");
  const [due, setDue] = useState(
    task?.dueAtUTC ? fromUtc(task.dueAtUTC) : noTime,
  );
  const [note, setNote] = useState("");

  async function submit() {
    const saved = await onSave({
      title,
      description,
      assigneeUserId: assigneeId,
      dueAtUTC: toUtc(due) || null,
      // The type and the first note can only be given to a new task.
      ...(!task && { type, handoverNote: note.trim() }),
    });
    return saved ? undefined : getFailure();
  }

  const isGeneralError = error && error.fields?.length === 0;
  return (
    <ValidatedForm className="card form" onSubmit={submit}>
      <Field label="Task title">
        <input
          name="title"
          required
          maxLength={TITLE_MAX_LENGTH}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>
      <div className="field-pair">
        <Field label="Assign to">
          <select
            name="assigneeUserId"
            value={assigneeId}
            onChange={(event) => setAssigneeId(event.target.value)}
          >
            <PeopleOptions people={people.data} userId={userId} task={task} />
          </select>
        </Field>
        {!task && (
          <Field label="Type">
            <select
              name="type"
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <option value="general">General</option>
              <option value="refill">Refill</option>
            </select>
          </Field>
        )}
      </div>
      <DateTimeFields
        label="Due"
        name="dueAtUTC"
        required={false}
        value={due}
        onChange={setDue}
        hint="You can leave this empty."
      />
      <Field label="Description (optional)">
        <textarea
          name="description"
          maxLength={DESCRIPTION_MAX_LENGTH}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
      {!task && (
        <Field label="Handover note (optional)">
          <textarea
            name="handoverNote"
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      )}
      {people.error && <Notice>{people.error.message}</Notice>}
      {isGeneralError && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
          Save task
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </ValidatedForm>
  );
}

// "Myself" comes first. Someone who lost access stays in the list while the
// task is still theirs, so that saving other changes does not move the task.
function PeopleOptions({ people, userId, task }) {
  const others = (people || []).filter((person) => person.id !== userId);
  const isAssigneeMissing =
    task &&
    task.assigneeUserId !== userId &&
    !others.some((person) => person.id === task.assigneeUserId);
  return (
    <>
      <option value={userId}>Myself</option>
      {others.map((person) => (
        <option key={person.id} value={person.id}>
          {person.displayName}
        </option>
      ))}
      {isAssigneeMissing && (
        <option value={task.assigneeUserId}>
          {task.assigneeName}
          {people && " (no longer has access)"}
        </option>
      )}
    </>
  );
}
