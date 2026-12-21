// A1: one saved prescription. A draft shows its steps. A confirmed prescription
// shows its medicines, and can be changed by making a new draft version.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import ConfirmedPrescription from "./ConfirmedPrescription.jsx";
import DraftSteps from "./DraftSteps.jsx";
import PrescriptionStatus from "./PrescriptionStatus.jsx";
import VersionHistory from "./VersionHistory.jsx";

export default function PrescriptionDetails({
  api,
  patientId,
  can,
  prescriptionId,
  isConfirming,
}) {
  const path = `/patients/${patientId}/prescriptions/${prescriptionId}`;
  const loaded = useLoad(api, path);
  // After a save, the server sends the new record. It replaces what was loaded,
  // so the next step never works with old details.
  const [changes, setChanges] = useState({});
  const { save, isSaving, error, clearError } = useSave(api);
  const showMessage = useMessage();
  // Which question is open: "delete", "archive" or nothing.
  const [question, setQuestion] = useState("");

  if (loaded.isLoading) return <LoadingRows label="Loading prescription" />;
  if (loaded.error) {
    return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  }

  const record = { ...loaded.data, ...changes };
  const { prescription, draftVersion, currentVersion } = record;
  const isArchived = prescription.status === "archived";
  const isEditingDraft = Boolean(draftVersion) && !isArchived;

  function reloadLatest() {
    clearError();
    setChanges({});
    loaded.reload();
  }

  async function deleteDraft() {
    const draftPath = `${path}/versions/${draftVersion.id}`;
    const saved = await save("DELETE", draftPath, {
      expectedRevision: draftVersion.revision,
    });
    setQuestion("");
    if (!saved) return;
    showMessage("Draft deleted.");
    if (!currentVersion) {
      window.location.hash = pageLink("prescriptions", "prescriptions");
      return;
    }
    setChanges((old) => ({
      ...old,
      prescription: saved.prescription,
      draftVersion: null,
    }));
  }

  async function archive() {
    const expectedRevision = prescription.revision;
    const saved = await save("POST", path + "/archive", { expectedRevision });
    setQuestion("");
    if (!saved) return;
    showMessage("Prescription archived.");
    window.location.hash = pageLink("prescriptions", "prescriptions");
  }

  const actions = [
    { label: "Archive", onSelect: () => setQuestion("archive") },
    ...(draftVersion
      ? [
          {
            label: "Delete draft",
            isDelete: true,
            onSelect: () => setQuestion("delete"),
          },
        ]
      : []),
  ];

  return (
    <div className="stack">
      <a
        className="text-link"
        href={pageLink("prescriptions", "prescriptions")}
      >
        <Icon name="chevron-left" size={18} />
        Prescriptions
      </a>
      <div className="page-head">
        <div className="title-and-badge">
          <h2 className="page-title">
            {prescription.title || "Untitled prescription"}
          </h2>
          <PrescriptionStatus prescription={prescription} />
        </div>
        {can.edit && !isArchived && (
          <MoreMenu label="More actions" actions={actions} />
        )}
      </div>
      {error && <Notice>{error.message}</Notice>}

      {/* While a draft is being checked, the form needs the whole width. */}
      <PageColumns
        side={
          !isEditingDraft && (
            <VersionHistory
              key={prescription.revision}
              api={api}
              path={path}
              hasVersions={Boolean(currentVersion || draftVersion)}
              isOpenAtStart
            />
          )
        }
      >
        {isEditingDraft && (
          <DraftSteps
            api={api}
            patientId={patientId}
            can={can}
            record={record}
            isConfirming={isConfirming}
            onChanged={setChanges}
            onReload={reloadLatest}
          />
        )}
        {currentVersion && (
          <ConfirmedPrescription
            api={api}
            path={path}
            can={can}
            record={record}
            onChanged={setChanges}
          />
        )}
        {!currentVersion && isArchived && (
          <p className="text">This was archived before it was confirmed.</p>
        )}
        {isEditingDraft && (
          <VersionHistory
            key={prescription.revision}
            api={api}
            path={path}
            hasVersions={Boolean(currentVersion || draftVersion)}
          />
        )}
      </PageColumns>

      {question === "delete" && (
        <ConfirmDialog
          title="Delete this draft?"
          confirmLabel="Delete"
          isBusy={isSaving}
          onConfirm={deleteDraft}
          onCancel={() => setQuestion("")}
        >
          <p>You cannot undo this. Confirmed versions and schedules stay.</p>
        </ConfirmDialog>
      )}
      {question === "archive" && (
        <ConfirmDialog
          title="Archive this prescription?"
          confirmLabel="Archive"
          confirmKind="caution"
          isBusy={isSaving}
          onConfirm={archive}
          onCancel={() => setQuestion("")}
        >
          <p>
            You can still read it, but you cannot change it or make new
            schedules from it. Schedules that already exist continue.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
