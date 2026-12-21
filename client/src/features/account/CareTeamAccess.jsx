// Account: who may help this patient, and with what. Only the owner sees this.
import { useState } from "react";
import Button from "../../shared/Button.jsx";
import ConfirmDialog from "../../shared/ConfirmDialog.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import MoreMenu from "../../shared/MoreMenu.jsx";
import Notice from "../../shared/Notice.jsx";
import { useMessage } from "../../shared/message.js";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import AccessForm from "./AccessForm.jsx";
import { describeRights } from "./accessLevels.js";

// Stands for the form of a caregiver who has no access yet.
const NEW_CAREGIVER = "new";

export default function CareTeamAccess({ api, patient }) {
  const path = `/patients/${patient.id}/access-grants`;
  const { data: grants, error, reload } = useLoad(api, path);
  const { save, isSaving, error: removeError } = useSave(api);
  const showMessage = useMessage();
  // The ID of the access that is being changed, NEW_CAREGIVER, or nothing.
  const [openForm, setOpenForm] = useState("");
  const [removedGrant, setRemovedGrant] = useState(null);

  const activeGrants = (grants || []).filter((grant) => !grant.revokedAt);

  function finishForm(message) {
    setOpenForm("");
    showMessage(message);
    reload();
  }

  async function removeAccess() {
    const saved = await save("POST", `${path}/${removedGrant.id}/revoke`, {
      expectedRevision: removedGrant.revision,
    });
    setRemovedGrant(null);
    if (saved) finishForm("Access removed.");
  }

  const form = {
    api,
    path,
    grants: grants || [],
    onSaved: finishForm,
    onCancel: () => setOpenForm(""),
  };

  return (
    <section className="card" aria-label="People who can help">
      <div className="page-head">
        <div>
          <h2 className="section-title">People who can help</h2>
          <p className="small">
            They see {patient.displayName} in their own MediMate account.
          </p>
        </div>
        {grants && openForm !== NEW_CAREGIVER && (
          <Button icon="plus" onClick={() => setOpenForm(NEW_CAREGIVER)}>
            Add caregiver
          </Button>
        )}
      </div>
      {openForm === NEW_CAREGIVER && <AccessForm {...form} />}
      {error && <LoadError error={error} onRetry={reload} />}
      {!grants && !error && <LoadingRows label="Loading people" rows={2} />}
      {grants && activeGrants.length === 0 && openForm !== NEW_CAREGIVER && (
        <p className="text">Nobody else has access yet.</p>
      )}
      {activeGrants.length > 0 && (
        <ul className="line-list">
          {activeGrants.map((grant) => (
            <li key={grant.id}>
              {openForm === grant.id ? (
                <AccessForm {...form} grant={grant} />
              ) : (
                <div className="note-row">
                  <div>
                    <strong>{grant.caregiverName}</strong>
                    <p className="small">
                      {describeRights(grant.permissions).join(". ")}
                    </p>
                  </div>
                  <MoreMenu
                    label={`Change access of ${grant.caregiverName}`}
                    actions={[
                      {
                        label: "Change access",
                        onSelect: () => setOpenForm(grant.id),
                      },
                      {
                        label: "Remove access",
                        isDelete: true,
                        onSelect: () => setRemovedGrant(grant),
                      },
                    ]}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {removeError && <Notice>{removeError.message}</Notice>}
      {removedGrant && (
        <ConfirmDialog
          title={`Remove access of ${removedGrant.caregiverName}?`}
          confirmLabel="Remove access"
          isBusy={isSaving}
          onConfirm={removeAccess}
          onCancel={() => setRemovedGrant(null)}
        >
          <p>
            They can no longer open {patient.displayName}. What they recorded
            stays. You can give access again later.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
