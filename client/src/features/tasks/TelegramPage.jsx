// C1: connect your own Telegram, so MediMate can send you short messages.
// Owner: Sahir. Connecting has two steps, which prove that the Telegram account
// is yours: start the bot in Telegram, then confirm that account here.
import { useEffect, useState } from "react";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { formatDate, formatTime } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";

const CHECK_SECONDS = 4;

export default function TelegramPage({ api }) {
  const { data, error, reload } = useLoad(api, "/me/channel-links");
  const { save, isSaving, error: saveError } = useSave(api);
  const showMessage = useMessage();
  // The private link to the bot. The server shows it only once.
  const [botLink, setBotLink] = useState("");

  const account = data?.links[0];
  const started = data?.challenges.find((one) => one.status === "proposed");
  const isWaiting = Boolean(botLink) && !account && !started;

  // While the person is in Telegram, look whether they have started the bot.
  useEffect(() => {
    if (!isWaiting) return undefined;
    const timer = setInterval(reload, CHECK_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [isWaiting, reload]);

  async function startConnecting() {
    const saved = await save("POST", "/me/channel-link-challenges", {
      provider: "telegram",
    });
    if (saved) setBotLink(saved.challengeUrl || "");
  }

  async function confirmAccount() {
    const path = `/me/channel-link-challenges/${started.id}/confirm`;
    const saved = await save("POST", path, {
      expectedRevision: started.revision,
      consent: true,
    });
    if (!saved) return;
    setBotLink("");
    showMessage("Telegram is connected.");
    reload();
  }

  async function disconnect() {
    const saved = await save("DELETE", `/me/channel-links/${account.id}`, {});
    if (!saved) return;
    setBotLink("");
    showMessage("Telegram is disconnected.");
    reload();
  }

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <LoadingRows label="Loading Telegram" rows={1} />;
  return (
    <section className="card" aria-label="Telegram">
      <div className="title-and-badge">
        <h2 className="section-title">Messages on Telegram</h2>
        <Badge tone={account ? "good" : "info"}>
          {account ? "Connected" : "Not connected"}
        </Badge>
      </div>
      <p className="text">
        Get a short message when someone gives you a task. It never names a
        patient or a medicine.
      </p>
      {!data.configured && (
        <Notice tone="info">
          Telegram is not set up for this app yet. Tasks and notes work without
          it.
        </Notice>
      )}
      {saveError && <Notice>{saveError.message}</Notice>}

      {account && (
        <>
          <p className="small">
            Account {account.accountHint}, since{" "}
            {formatDate(account.consentedAt)}
          </p>
          <div>
            <Button isBusy={isSaving} onClick={disconnect}>
              Disconnect
            </Button>
          </div>
        </>
      )}
      {!account && !botLink && !started && (
        <div>
          <Button
            kind="go"
            isBusy={isSaving}
            disabled={!data.configured}
            onClick={startConnecting}
          >
            Connect Telegram
          </Button>
        </div>
      )}
      {isWaiting && <OpenBot botLink={botLink} />}
      {started && !account && (
        <ConfirmAccount
          challenge={started}
          isSaving={isSaving}
          onConfirm={confirmAccount}
        />
      )}
    </section>
  );
}

function OpenBot({ botLink }) {
  return (
    <div className="stack">
      <p className="text">
        Open the bot in Telegram and press <strong>Start</strong>. Then come
        back here. The link works for 10 minutes and is only for you.
      </p>
      <ExternalLink href={botLink}>Open the bot</ExternalLink>
      <p className="small" role="status">
        Waiting for you to press Start…
      </p>
    </div>
  );
}

function ConfirmAccount({ challenge, isSaving, onConfirm }) {
  const [isMine, setIsMine] = useState(false);
  return (
    <div className="stack">
      <p className="text">
        Telegram account {challenge.accountHint} pressed Start. Confirm it
        before {formatTime(challenge.expiresAt)}.
      </p>
      <CheckField checked={isMine} onChange={setIsMine}>
        This is my account, and I agree to get short messages there
      </CheckField>
      <Button
        kind="save"
        icon="check"
        isBusy={isSaving}
        disabled={!isMine}
        onClick={onConfirm}
      >
        Confirm
      </Button>
    </div>
  );
}
