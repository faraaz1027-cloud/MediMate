// C3: who checks a missed dose, and how long to wait first. Only the owner sees
// this. One sentence shows the choice, and the form opens on request.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import FollowUpSettingsForm from "./FollowUpSettingsForm.jsx";

export default function FollowUpSettings({ api, base, canChange }) {
  const path = base + "/followup-settings";
  const { data, error, reload } = useLoad(api, path);
  const showMessage = useMessage();
  const [isOpen, setIsOpen] = useState(false);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return null;

  const { settings, caregivers } = data;
  if (isOpen) {
    return (
      <FollowUpSettingsForm
        api={api}
        path={path}
        settings={settings}
        caregivers={caregivers}
        onCancel={() => setIsOpen(false)}
        onSaved={() => {
          setIsOpen(false);
          showMessage("Settings saved.");
          reload();
        }}
      />
    );
  }
  return (
    <div className="page-head">
      <p className="text">{describeSettings(settings, caregivers)}</p>
      {canChange && (
        <Button onClick={() => setIsOpen(true)}>
          {settings.enabled ? "Change" : "Set up"}
        </Button>
      )}
    </div>
  );
}

function describeSettings({ enabled, caregiverUserId, delayMinutes }, people) {
  if (!enabled) return "Nobody is asked to check missed doses yet.";
  const caregiver = people.find((person) => person.id === caregiverUserId);
  if (!caregiver) {
    return "The chosen caregiver no longer has access. Choose someone else.";
  }
  return `${caregiver.displayName} is asked to check when a dose is not recorded within ${delayMinutes} minutes.`;
}
