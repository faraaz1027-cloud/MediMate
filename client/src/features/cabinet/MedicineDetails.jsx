// B1: one medicine in the cabinet. View, edit, archive or remove it.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Badge from "../../shared/Badge.jsx";
import Button from "../../shared/Button.jsx";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import ExternalLink from "../../shared/ExternalLink.jsx";
import Icon from "../../shared/Icon.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import PageColumns from "../../shared/PageColumns.jsx";
import { formatDate } from "../../shared/dates.js";
import { useMessage } from "../../shared/message.js";
import { rxNavLink } from "../../shared/sourceLinks.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import EditMedicine from "./EditMedicine.jsx";
import MedicineHistory from "./MedicineHistory.jsx";
import { readMedicineName } from "./medicineNames.js";

const statusNames = {
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  archived: "Archived",
  removed: "Removed",
};
const statusTones = { active: "good", paused: "warning" };

export default function MedicineDetails({
  api,
  patientId,
  canEdit,
  medicineId,
}) {
  const path = `/patients/${patientId}/cabinet-items/${medicineId}`;
  const { data: medicine, error, isLoading, reload } = useLoad(api, path);
  const { save, isSaving, error: saveError } = useSave(api);
  const showMessage = useMessage();
  const [isEditing, setIsEditing] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  async function archive() {
    const expectedRevision = medicine.revision;
    const saved = await save("POST", path + "/archive", { expectedRevision });
    if (!saved) return;
    showMessage("Medicine archived.");
    reload();
  }

  async function remove() {
    const expectedRevision = medicine.revision;
    const saved = await save("DELETE", path, { expectedRevision });
    setIsRemoving(false);
    if (!saved) return;
    showMessage("Medicine removed.");
    window.location.hash = pageLink("medicines", "cabinet");
  }

  if (isLoading) return <LoadingRows label="Loading medicine" />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { title } = readMedicineName(medicine.displayName);
  const isActive = medicine.status === "active";
  // An active record can be in use, paused or completed.
  const status = isActive ? medicine.usageStatus || "active" : medicine.status;
  const actions = [
    ...(isActive ? [{ label: "Archive", onSelect: archive }] : []),
    {
      label: "Remove",
      isDelete: true,
      onSelect: () => setIsRemoving(true),
    },
  ];

  return (
    <div className="stack">
      <a className="text-link" href={pageLink("medicines", "cabinet")}>
        <Icon name="chevron-left" size={18} />
        My cabinet
      </a>
      <div className="page-head">
        <h2 className="page-title">{title}</h2>
        {canEdit && medicine.status !== "removed" && (
          <div className="button-row">
            {isActive && !isEditing && (
              <Button onClick={() => setIsEditing(true)}>Edit</Button>
            )}
            <MoreMenu label="More actions" actions={actions} />
          </div>
        )}
      </div>
      {saveError && <Notice>{saveError.message}</Notice>}

      <PageColumns
        side={
          <MedicineHistory
            key={medicine.revision}
            api={api}
            path={path + "/revisions"}
            isOpenAtStart
          />
        }
      >
        {isEditing ? (
          <EditMedicine
            api={api}
            path={path}
            medicine={medicine}
            onCancel={() => setIsEditing(false)}
            onSaved={() => {
              setIsEditing(false);
              showMessage("Changes saved.");
              reload();
            }}
          />
        ) : (
          <section className="card" aria-label="Medicine details">
            <dl className="facts">
              <dt>Status</dt>
              <dd>
                <Badge tone={statusTones[status]}>{statusNames[status]}</Badge>
              </dd>
              <dt>Full name</dt>
              <dd>{medicine.displayName}</dd>
              <dt>Strength</dt>
              <dd>{medicine.strengthText || "Not entered"}</dd>
              <dt>Form</dt>
              <dd>{medicine.form || "Not entered"}</dd>
              <dt>Source</dt>
              <dd>
                <MedicineSource medicine={medicine} />
              </dd>
            </dl>
            <a
              className="button button-secondary"
              href={pageLink("medicines", "label-info", medicine.id)}
            >
              Label information
            </a>
          </section>
        )}
      </PageColumns>

      {isRemoving && (
        <ConfirmDialog
          title={`Remove ${title}?`}
          confirmLabel="Remove"
          isBusy={isSaving}
          onConfirm={remove}
          onCancel={() => setIsRemoving(false)}
        >
          <p>
            It disappears from your cabinet. Prescriptions and dose history that
            mention it are kept.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function MedicineSource({ medicine }) {
  if (!medicine.source) return "Added by you";
  return (
    <>
      RxNorm, saved {formatDate(medicine.source.retrievedAt)}{" "}
      <ExternalLink href={rxNavLink(medicine.source.externalId)}>
        View in RxNav
      </ExternalLink>
    </>
  );
}
