// A3: the frame that the three short stock forms share.
// `onSave` gets the form's fields, saves them, and returns the server's answer.
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import ValidatedForm from "../../shared/ValidatedForm.jsx";

export default function StockForm({
  title,
  saving,
  onSave,
  onCancel,
  children,
}) {
  const box = useShowOnScreen();
  const { isSaving, error, getFailure } = saving;
  const isGeneralError = error && error.fields?.length === 0;

  async function submit(event) {
    const saved = await onSave(new FormData(event.currentTarget));
    return saved ? undefined : getFailure();
  }

  return (
    <section className="card" aria-label={title} ref={box}>
      <h3 className="section-title">{title}</h3>
      <ValidatedForm className="form" onSubmit={submit}>
        {children}
        {isGeneralError && <Notice>{error.message}</Notice>}
        <div className="button-row">
          <Button kind="save" icon="check" type="submit" isBusy={isSaving}>
            Save
          </Button>
          <Button disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </ValidatedForm>
    </section>
  );
}
