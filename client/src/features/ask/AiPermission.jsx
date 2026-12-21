// B4: the owner decides whether medicine details may be sent to the AI service.
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";

export default function AiPermission({
  api,
  path,
  settings,
  isOwner,
  onSaved,
}) {
  const showMessage = useMessage();
  const { save, isSaving, error } = useSave(api);

  async function setAllowed(isAllowed) {
    const saved = await save("PUT", path, {
      isAllowed,
      expectedRevision: settings.revision,
    });
    if (!saved) return;
    showMessage(isAllowed ? "AI answers are on." : "AI answers are off.");
    onSaved();
  }

  if (!settings.isAiConnected) {
    return (
      <Notice tone="info">
        AI answers are not set up yet. Ask still shows your ingredient lists and
        the exact text of your labels.
      </Notice>
    );
  }
  if (settings.isAllowed) {
    if (!isOwner) return null;
    return (
      <div>
        <Button
          kind="quiet"
          isBusy={isSaving}
          onClick={() => setAllowed(false)}
        >
          Turn off AI answers
        </Button>
        {error && <Notice>{error.message}</Notice>}
      </div>
    );
  }
  return (
    <Notice
      tone="info"
      title="Use AI to answer questions?"
      action={
        isOwner && (
          <Button
            kind="save"
            icon="check"
            isBusy={isSaving}
            onClick={() => setAllowed(true)}
          >
            Allow AI answers
          </Button>
        )
      }
    >
      <p className="text">
        Then you can ask anything, not only about your labels. Questions,
        earlier answers, medicine names, ingredients and label text are sent to
        Groq, an AI service. Your name, notes, doses and prescriptions are never
        sent.
        {!isOwner && " Only the patient’s owner can turn this on."}
      </p>
      {error && <p className="text">{error.message}</p>}
    </Notice>
  );
}
