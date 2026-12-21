// B2: a private note about a medicine. It is never mixed with the label text.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import Field from "../../shared/Field.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";

const NOTE_MAX_LENGTH = 2000;

export default function MyNote({ api, path, card, canEdit, onSaved }) {
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);
  const [note, setNote] = useState(card.personalNote);
  const [isDeleting, setIsDeleting] = useState(false);

  async function saveNote(text, message) {
    const saved = await save("PATCH", path, {
      expectedRevision: card.revision,
      personalNote: text,
    });
    if (!saved) return;
    setNote(text);
    showMessage(message);
    onSaved();
  }

  async function deleteNote() {
    await saveNote("", "Note deleted.");
    setIsDeleting(false);
  }

  return (
    <section className="card my-note" aria-label="My note">
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          saveNote(note, "Note saved.");
        }}
      >
        <Field
          label="My note"
          hint="Only people you share this patient with can see it."
        >
          <textarea
            rows={5}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            disabled={!canEdit}
            placeholder="Questions for the pharmacist"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        {error && <Notice>{error.message}</Notice>}
        {canEdit && (
          <div className="button-row">
            <Button
              kind="save"
              icon="check"
              type="submit"
              isBusy={isSaving}
              disabled={note === card.personalNote}
            >
              Save note
            </Button>
            {card.personalNote && (
              <Button kind="quiet" onClick={() => setIsDeleting(true)}>
                Delete note
              </Button>
            )}
          </div>
        )}
      </form>
      {isDeleting && (
        <ConfirmDialog
          title="Delete this note?"
          confirmLabel="Delete note"
          isBusy={isSaving}
          onConfirm={deleteNote}
          onCancel={() => setIsDeleting(false)}
        >
          <p>The label stays. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
