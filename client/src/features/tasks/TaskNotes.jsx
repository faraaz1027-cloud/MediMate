// C1: handover notes, so the next person knows what was done. Everyone can
// change or delete only their own notes.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import LoadError from "../../shared/LoadError.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useList } from "../../shared/useList.js";
import { useSave } from "../../shared/useSave.js";
import NoteForm from "./NoteForm.jsx";

export default function TaskNotes({
  api,
  path,
  userId,
  canEdit,
  canAdd,
  onChanged,
}) {
  const notesPath = path + "/notes";
  const notes = useList(api, notesPath);
  const { save, isSaving, error } = useSave(api);
  // The note that is being changed, and the note that is being deleted.
  const [editedNote, setEditedNote] = useState(null);
  const [deletedNote, setDeletedNote] = useState(null);

  function finishChange(message) {
    setEditedNote(null);
    setDeletedNote(null);
    notes.reload();
    onChanged(message);
  }

  async function addNote(text) {
    const saved = await save("POST", notesPath, { text });
    if (saved) finishChange("Note added.");
  }

  async function changeNote(text) {
    const saved = await save("PATCH", `${notesPath}/${editedNote.id}`, {
      expectedRevision: editedNote.revision,
      text,
    });
    if (saved) finishChange("Note changed.");
  }

  async function deleteNote() {
    const saved = await save("DELETE", `${notesPath}/${deletedNote.id}`, {
      expectedRevision: deletedNote.revision,
    });
    if (saved) finishChange("Note deleted.");
  }

  const isEmpty = !notes.isLoading && !notes.error && notes.rows.length === 0;
  return (
    <section className="card" aria-label="Handover notes">
      <h3 className="section-title">Handover notes</h3>
      {notes.error && <LoadError error={notes.error} onRetry={notes.reload} />}
      {isEmpty && <p className="small">No notes yet.</p>}
      {notes.rows.length > 0 && (
        <ul className="line-list">
          {notes.rows.map((note) => (
            <li key={note.id}>
              {note.id === editedNote?.id ? (
                <NoteForm
                  label="Change the note"
                  firstText={note.text}
                  submitLabel="Save note"
                  isSaving={isSaving}
                  onSave={changeNote}
                  onCancel={() => setEditedNote(null)}
                />
              ) : (
                <NoteRow
                  note={note}
                  canChange={canEdit && note.authorUserId === userId}
                  onEdit={() => setEditedNote(note)}
                  onDelete={() => setDeletedNote(note)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {notes.hasMore && (
        <Button isBusy={notes.isLoadingMore} onClick={notes.loadMore}>
          Show more
        </Button>
      )}
      {error && <Notice>{error.message}</Notice>}
      {canAdd && !editedNote && (
        <NoteForm
          // A new key empties the form after a note is added.
          key={notes.rows[0]?.id}
          label="New note"
          submitLabel="Add note"
          isSaving={isSaving}
          onSave={addNote}
        />
      )}
      {deletedNote && (
        <ConfirmDialog
          title="Delete this note?"
          confirmLabel="Delete note"
          isBusy={isSaving}
          onConfirm={deleteNote}
          onCancel={() => setDeletedNote(null)}
        >
          <blockquote>{deletedNote.text}</blockquote>
          <p className="small">
            The history of the task still shows that this note existed.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function NoteRow({ note, canChange, onEdit, onDelete }) {
  const editedText = note.revision > 0 ? ", edited" : "";
  return (
    <div className="note-row">
      <div>
        <p className="text keep-lines">{note.text}</p>
        <p className="small">
          Note from {note.authorName}, {formatDateTime(note.createdAt)}
          {editedText}
        </p>
      </div>
      {canChange && (
        <MoreMenu
          label="Change this note"
          actions={[
            { label: "Edit note", onSelect: onEdit },
            { label: "Delete note", onSelect: onDelete, isDelete: true },
          ]}
        />
      )}
    </div>
  );
}
