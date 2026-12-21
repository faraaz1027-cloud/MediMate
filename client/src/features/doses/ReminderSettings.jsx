// C2: turn the owner's Telegram reminders on or off.
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import Help from "../../shared/Help.jsx";
import LoadError from "../../shared/LoadError.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useSave } from "../../shared/useSave.js";

export default function ReminderSettings({ api, base, reminders, canChange }) {
  const { data: settings, error: loadError, reload } = reminders;
  const { save, isSaving, error } = useSave(api);
  const showMessage = useMessage();

  if (loadError) return <LoadError error={loadError} onRetry={reload} />;
  if (!settings) return null;
  const isReady = settings.configured && settings.channelLinked;

  // The owner agrees by pressing "Turn on", right below the explanation.
  async function change(enabled) {
    const saved = await save("PUT", base + "/dose-reminder-settings", {
      expectedRevision: settings.revision,
      enabled,
      ...(enabled && { consent: true }),
    });
    if (!saved) return;
    showMessage(enabled ? "Reminders are on." : "Reminders are off.");
    reload();
  }

  return (
    <section className="card" aria-label="Reminders">
      <div className="title-and-badge">
        <h2 className="section-title">Reminders</h2>
        <Badge tone={settings.enabled ? "good" : "info"}>
          {settings.enabled ? "On" : "Off"}
        </Badge>
        <Help label="About reminders">
          <p>
            Only the patient’s owner gets reminders, in their own Telegram chat.
            The message never names a medicine.
          </p>
          <p>A reminder that is more than 60 minutes late is not sent.</p>
        </Help>
      </div>
      <p className="text">
        {canChange
          ? "MediMate can send you a short Telegram message when a dose is due."
          : "Only the patient’s owner can turn reminders on or off."}
      </p>
      <ChannelLine settings={settings} canChange={canChange} />
      {error && <Notice>{error.message}</Notice>}
      {canChange && (
        <div>
          <Button
            kind={settings.enabled ? "secondary" : "save"}
            isBusy={isSaving}
            disabled={!settings.enabled && !isReady}
            onClick={() => change(!settings.enabled)}
          >
            {settings.enabled ? "Turn off reminders" : "Turn on reminders"}
          </Button>
        </div>
      )}
    </section>
  );
}

// Says what is still missing before a message can arrive.
function ChannelLine({ settings, canChange }) {
  if (!settings.configured) {
    return (
      <p className="small">
        Telegram is not set up for this app yet, so no message can be sent.
      </p>
    );
  }
  if (settings.channelLinked || !canChange) return null;
  return (
    <p className="text">
      Your Telegram is not connected yet.{" "}
      <a className="text-link" href={pageLink("care-team", "telegram")}>
        Connect Telegram
      </a>
    </p>
  );
}
