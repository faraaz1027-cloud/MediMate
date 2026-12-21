// C1: one line about the newest Telegram message for this task.
import Button from "../../shared/Button.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { describeMessage } from "../../shared/telegramText.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";

const TRIES_MAX = 3;

export default function TaskMessage({ api, path, task, canSend, changes }) {
  const messagesPath = path + "/notifications?limit=1";
  const { data, meta, reload } = useLoad(api, messagesPath, changes);
  const { save, isSaving, error } = useSave(api);
  const showMessage = useMessage();

  const message = data?.[0];
  if (!message) return null;

  // The server has the same rule. This only hides a button that cannot work.
  const canSendAgain =
    canSend &&
    meta.telegramConfigured &&
    !task.acknowledgedAt &&
    ["failed", "disabled", "suppressed"].includes(message.status) &&
    message.attemptCount < TRIES_MAX &&
    message.recipientId === task.assigneeUserId &&
    message.generation === (task.assignmentGeneration || 0);

  async function sendAgain() {
    const retryPath = `${path}/notifications/${message.id}/retry`;
    const saved = await save("POST", retryPath, {});
    if (!saved) return;
    showMessage("The message will be sent again.");
    reload();
  }

  return (
    <>
      <p className="small">
        {describeMessage({
          what: "Telegram message",
          message,
          attempts: message.attempts,
        })}
      </p>
      {error && <Notice>{error.message}</Notice>}
      {canSendAgain && (
        <Button kind="quiet" isBusy={isSaving} onClick={sendAgain}>
          Send the message again
        </Button>
      )}
    </>
  );
}
