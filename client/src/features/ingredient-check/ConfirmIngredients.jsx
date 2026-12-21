// B3: checks the ingredient lists that nobody has confirmed yet, all in one
// place, and then compares the medicines.
import { useEffect, useState } from "react";
import { pageLink } from "../../app/navigation.js";
import Button from "../../shared/Button.jsx";
import CheckField from "../../shared/CheckField.jsx";
import LoadingRows from "../../shared/LoadingRows.jsx";
import Notice from "../../shared/Notice.jsx";
import { useSave } from "../../shared/useSave.js";
import { useShowOnScreen } from "../../shared/useShowOnScreen.js";
import { readMedicineName } from "../cabinet/medicineNames.js";
import { joinNames } from "./results.js";

// Loads the ingredient list of each medicine from RxNorm.
// A list that cannot be loaded gets an `error` instead of `data`.
function useIngredientLists(api, base, medicines) {
  const [lists, setLists] = useState(null);
  const ids = medicines.map((medicine) => medicine.id).join(",");

  useEffect(() => {
    const controller = new AbortController();
    async function loadOne(id) {
      const path = `${base}/cabinet-items/${id}/ingredient-candidates`;
      try {
        const { data } = await api(path, { signal: controller.signal });
        return { id, data };
      } catch (error) {
        return { id, error };
      }
    }
    Promise.all(ids.split(",").map(loadOne)).then((loaded) => {
      if (!controller.signal.aborted) setLists(loaded);
    });
    return () => controller.abort();
  }, [api, base, ids]);

  return lists;
}

export default function ConfirmIngredients({
  api,
  base,
  medicines,
  onConfirmed,
  onCancel,
}) {
  const box = useShowOnScreen();
  // The names on screen must not change while confirmations are being saved.
  const [waiting] = useState(medicines);
  const lists = useIngredientLists(api, base, waiting);
  const { save, isSaving, error } = useSave(api);
  const [checkedIds, setCheckedIds] = useState([]);

  if (!lists) {
    return (
      <section className="card" aria-label="Check the ingredients" ref={box}>
        <LoadingRows label="Loading ingredients" />
      </section>
    );
  }

  const loaded = lists.filter((list) => list.data);
  const isComplete = loaded.every((list) => checkedIds.includes(list.id));

  function setChecked(id, isChecked) {
    setCheckedIds((old) =>
      isChecked ? [...old, id] : old.filter((one) => one !== id),
    );
  }

  async function confirmAll() {
    for (const { id, data } of loaded) {
      const path = `${base}/cabinet-items/${id}/ingredient-confirmation`;
      const saved = await save("PUT", path, {
        expectedRevision: data.confirmationRevision,
        expectedCabinetRevision: data.cabinetItem.revision,
        expectedContentHash: data.contentHash,
        reviewed: true,
      });
      if (!saved) return;
    }
    onConfirmed();
  }

  return (
    <section className="card" aria-label="Check the ingredients">
      <div>
        <h2 className="section-title">Check the ingredients first</h2>
        <p className="small">
          Compare each list with your package. You only do this once for each
          medicine, unless its details change.
        </p>
      </div>
      <ul className="confirm-list">
        {lists.map(({ id, data, error: loadError }) => {
          const medicine = waiting.find((one) => one.id === id);
          const { title, details } = readMedicineName(medicine.displayName);
          if (loadError) {
            return (
              <li key={id}>
                <Notice tone="warning" title={title}>
                  {loadError.message} The check will not be complete.
                </Notice>
              </li>
            );
          }
          const names = data.ingredients.map((one) => one.displayName);
          return (
            <li key={id}>
              <CheckField
                checked={checkedIds.includes(id)}
                disabled={isSaving}
                onChange={(isChecked) => setChecked(id, isChecked)}
              >
                <strong>{title}</strong>
                <span className="block">Contains {joinNames(names)}</span>
                <span className="small block">
                  {details ? details + ". " : ""}
                  These are all the ingredients on my package.
                </span>
              </CheckField>
              <a
                className="text-link"
                href={pageLink("medicines", "cabinet", id)}
              >
                Not right?
              </a>
            </li>
          );
        })}
      </ul>
      {error && <Notice>{error.message}</Notice>}
      <div className="button-row">
        <Button
          kind="save"
          icon="check"
          isBusy={isSaving}
          disabled={!isComplete}
          onClick={confirmAll}
        >
          {loaded.length > 0 ? "Confirm and compare" : "Compare anyway"}
        </Button>
        <Button disabled={isSaving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
