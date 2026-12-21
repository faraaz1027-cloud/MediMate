// B3 Ingredient check. Owner: Faraaz.
//   #/medicines/ingredient-check        choose medicines and compare
//   #/medicines/ingredient-check/all    every saved check
//   #/medicines/ingredient-check/{id}   one saved check
import { useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import LoadError from "../../shared/LoadError.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useLoad } from "../../shared/useLoad.js";
import { useSave } from "../../shared/useSave.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import AllChecks from "./AllChecks.jsx";
import CheckResult from "./CheckResult.jsx";
import ConfirmIngredients from "./ConfirmIngredients.jsx";
import RecentChecks from "./RecentChecks.jsx";
import { joinNames } from "./results.js";

const MEDICINES_MIN = 2;
const MEDICINES_MAX = 20;

function openCheck(id) {
  window.location.hash = pageLink("medicines", "ingredient-check", id);
}

export default function IngredientCheckPage({
  api,
  patientId,
  canEdit,
  detail,
}) {
  const base = `/patients/${patientId}`;
  if (detail === "all") return <AllChecks api={api} base={base} />;
  return (
    <CompareMedicines
      api={api}
      base={base}
      canEdit={canEdit}
      openCheckId={detail}
    />
  );
}

function CompareMedicines({ api, base, canEdit, openCheckId }) {
  const medicines = useLoad(api, base + "/medicine-facts");
  const { save, isSaving, error } = useSave(api);
  const [chosenIds, setChosenIds] = useState([]);
  const [isConfirming, setIsConfirming] = useState(false);

  if (medicines.isLoading) return <LoadingRows label="Loading medicines" />;
  if (medicines.error) {
    return <LoadError error={medicines.error} onRetry={medicines.reload} />;
  }

  const chosen = medicines.data.filter((one) => chosenIds.includes(one.id));
  // A medicine you typed has no ingredient list, so there is nothing to confirm.
  const toConfirm = chosen.filter(
    (medicine) => medicine.hasIngredientSource && !medicine.ingredients,
  );

  function toggle(id) {
    setIsConfirming(false);
    setChosenIds((old) =>
      old.includes(id) ? old.filter((one) => one !== id) : [...old, id],
    );
  }

  async function compare() {
    const check = await save("POST", base + "/ingredient-reviews", {
      cabinetItemIds: chosenIds,
    });
    if (!check) return;
    setIsConfirming(false);
    medicines.reload();
    openCheck(check.id);
  }

  function startCompare() {
    if (toConfirm.length > 0) {
      setIsConfirming(true);
      return;
    }
    compare();
  }

  const isEnough = chosenIds.length >= MEDICINES_MIN;
  // Blue leads to the next step. It turns white once a result is on screen.
  const isNextStep = !isConfirming && !openCheckId;

  return (
    <div className="pick-and-check">
      <div className="stack">
        <section className="stack" aria-label="Choose medicines">
          <h2 className="section-title">Choose medicines to compare</h2>
          <MedicineChoices
            medicines={medicines.data}
            chosenIds={chosenIds}
            canEdit={canEdit}
            onToggle={toggle}
          />
          {error && <Notice>{error.message}</Notice>}
          {canEdit && medicines.data.length >= MEDICINES_MIN && (
            <Button
              kind={isNextStep ? "go" : "secondary"}
              disabled={!isEnough || isConfirming}
              isBusy={isSaving}
              onClick={startCompare}
            >
              {isEnough
                ? `Compare ${chosenIds.length} medicines`
                : `Choose ${MEDICINES_MIN - chosenIds.length} more to compare`}
            </Button>
          )}
        </section>
        <RecentChecks
          api={api}
          base={base}
          openCheckId={openCheckId}
          onOpen={() => setIsConfirming(false)}
        />
      </div>

      {isConfirming && (
        <ConfirmIngredients
          api={api}
          base={base}
          medicines={toConfirm}
          onConfirmed={compare}
          onCancel={() => setIsConfirming(false)}
        />
      )}
      {!isConfirming && openCheckId && (
        <CheckResult
          key={openCheckId}
          api={api}
          base={base}
          checkId={openCheckId}
          canEdit={canEdit}
          onCheckAgain={(ids) => {
            const activeIds = medicines.data.map((medicine) => medicine.id);
            setChosenIds(ids.filter((id) => activeIds.includes(id)));
            openCheck("");
          }}
        />
      )}
    </div>
  );
}

function MedicineChoices({ medicines, chosenIds, canEdit, onToggle }) {
  if (medicines.length < MEDICINES_MIN) {
    return (
      <p className="text">
        You need at least two medicines in your cabinet to compare them.
      </p>
    );
  }
  const isFull = chosenIds.length >= MEDICINES_MAX;
  return (
    <div className="choice-list">
      {medicines.map((medicine) => {
        const { title, details } = readMedicineName(medicine.displayName);
        const isChosen = chosenIds.includes(medicine.id);
        return (
          <label className="choice" key={medicine.id}>
            <input
              type="checkbox"
              checked={isChosen}
              disabled={!canEdit || (isFull && !isChosen)}
              onChange={() => onToggle(medicine.id)}
            />
            <span className="row-text">
              <strong>{title}</strong>
              <span>{describeIngredients(medicine, details)}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

function describeIngredients(medicine, details) {
  if (medicine.ingredients) {
    return "Contains " + joinNames(medicine.ingredients);
  }
  if (!medicine.hasIngredientSource) return "No ingredient list";
  return details || "Ingredients not confirmed yet";
}
