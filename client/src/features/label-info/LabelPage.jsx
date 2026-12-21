// B2 Label information. Owner: Faraaz.
// The medicine comes from the address: #/medicines/label-info/{medicine id}.
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useLoad } from "../../shared/useLoad.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import ChooseLabel from "./ChooseLabel.jsx";
import MyNote from "./MyNote.jsx";
import SavedLabel from "./SavedLabel.jsx";

export default function LabelPage({ api, patientId, canEdit, detail }) {
  const base = `/patients/${patientId}/cabinet-items`;
  const list = useLoad(api, base + "?status=all&limit=100");

  if (list.isLoading) return <LoadingRows label="Loading medicines" />;
  if (list.error) return <LoadError error={list.error} onRetry={list.reload} />;

  const active = list.data.filter((one) => one.status === "active");
  const medicine = list.data.find((one) => one.id === detail) || active[0];
  if (!medicine) {
    return (
      <div className="empty">
        <p>Add a medicine to your cabinet first. Its label appears here.</p>
        <a
          className="button button-go"
          href={pageLink("medicines", "cabinet", "add")}
        >
          Add medicine
        </a>
      </div>
    );
  }

  // An archived medicine can still be opened from the cabinet.
  const choices = active.includes(medicine) ? active : [medicine, ...active];
  return (
    <div className="stack">
      <label className="picker">
        <span>Medicine</span>
        <select
          value={medicine.id}
          onChange={(event) => {
            const id = event.target.value;
            window.location.hash = pageLink("medicines", "label-info", id);
          }}
        >
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {getChoiceName(choice)}
            </option>
          ))}
        </select>
      </label>
      <MedicineLabel
        key={medicine.id}
        api={api}
        path={`${base}/${medicine.id}`}
        medicine={medicine}
        canEdit={canEdit && medicine.status === "active"}
      />
    </div>
  );
}

function getChoiceName(medicine) {
  const { title, details } = readMedicineName(medicine.displayName);
  return details ? `${title}, ${details}` : title;
}

function MedicineLabel({ api, path, medicine, canEdit }) {
  const card = useLoad(api, path + "/information-card");
  const [isChanging, setIsChanging] = useState(false);

  if (card.isLoading) return <LoadingRows label="Loading label" />;
  if (card.error) return <LoadError error={card.error} onRetry={card.reload} />;

  const hasLabel = card.data.availability === "available";
  const isChoosing = canEdit && (isChanging || !hasLabel);

  function finishChoosing() {
    setIsChanging(false);
    card.reload();
  }

  return (
    <div className="label-page">
      <div className="stack">
        {hasLabel && card.data.itemChanged && !isChanging && (
          <Notice
            tone="warning"
            title="Check this label again"
            action={
              canEdit && (
                <Button onClick={() => setIsChanging(true)}>Check label</Button>
              )
            }
          >
            The medicine changed after this label was saved.
          </Notice>
        )}
        {isChoosing && (
          <ChooseLabel
            api={api}
            path={path}
            medicine={medicine}
            card={card.data}
            onSaved={finishChoosing}
            onCancel={hasLabel ? () => setIsChanging(false) : null}
          />
        )}
        {!isChoosing && hasLabel && (
          <SavedLabel
            api={api}
            path={path}
            medicine={medicine}
            card={card.data}
            canEdit={canEdit}
            onChange={() => setIsChanging(true)}
            onRemoved={card.reload}
          />
        )}
        {!isChoosing && !hasLabel && (
          <p className="text">No label is saved for this medicine.</p>
        )}
      </div>
      <MyNote
        api={api}
        path={path + "/information-card/note"}
        card={card.data}
        canEdit={canEdit}
        onSaved={card.reload}
      />
    </div>
  );
}
