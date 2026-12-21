// C4: notes about how the patient feels. The notes of these dates go into the
// PDF. An old text is never lost: the server keeps every version.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import { formatDateTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import HealthNoteForm from "./HealthNoteForm.jsx";

// Stands for the form of a note that does not exist yet.
const NEW_NOTE = "new";

export default function HealthNotes({ api, base, query, canWrite }) {
  const path = base + "/health-notes";
  const { data: notes, error, reload } = useLoad(api, `${path}?${query}`);
  const showMessage = useMessage();
  // The ID of the note whose form is open, NEW_NOTE, or nothing.
  const [openForm, setOpenForm] = useState("");

  const form = {
    api,
    path,
    onCancel: () => setOpenForm(""),
    onSaved: () => {
      setOpenForm("");
      showMessage("Note saved.");
      reload();
    },
  };

  return (
    <section className="card" aria-label="Health notes">
      <div className="page-head">
        <div>
          <h2 className="section-title">Health notes</h2>
          <p className="small">
            How did the patient feel? What do you want to ask the doctor?
          </p>
        </div>
        {canWrite && openForm !== NEW_NOTE && (
          <Button icon="plus" onClick={() => setOpenForm(NEW_NOTE)}>
            Add note
          </Button>
        )}
      </div>
      {openForm === NEW_NOTE && <HealthNoteForm {...form} />}
      {error && <LoadError error={error} onRetry={reload} />}
      {!notes && !error && <LoadingRows label="Loading notes" rows={2} />}
      {notes?.length === 0 && <p className="text">No notes in these dates.</p>}
      {notes?.length > 0 && (
        <ul className="line-list">
          {notes.map((note) => (
            <li key={note.id}>
              {openForm === note.id ? (
                <HealthNoteForm note={note} {...form} />
              ) : (
                <div className="note-row">
                  <div>
                    <p className="text keep-lines">{note.text}</p>
                    <p className="small">
                      {formatDateTime(note.recordedAt)}
                      {note.revision > 0 && ", edited"}
                    </p>
                  </div>
                  {canWrite && (
                    <Button kind="quiet" onClick={() => setOpenForm(note.id)}>
                      Edit
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
