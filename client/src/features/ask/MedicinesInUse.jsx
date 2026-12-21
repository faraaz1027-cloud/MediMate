// B4: shows which medicines Ask may look at. Any of them can be left out.
import CheckField from "../../shared/CheckField.jsx";
import { readMedicineName } from "../cabinet/medicineNames.js";

function describe(medicine) {
  if (medicine.hasLabel && medicine.ingredients) {
    return "Label and ingredients saved";
  }
  if (medicine.hasLabel) return "Label saved";
  if (medicine.ingredients) return "Ingredients saved, no label yet";
  return medicine.hasIngredientSource
    ? "No label yet"
    : "Added by you, no label";
}

export default function MedicinesInUse({ medicines, includedIds, onToggle }) {
  return (
    <section className="card" aria-label="Medicines Ask can see">
      <h2 className="section-title">Medicines Ask can see</h2>
      <div className="tick-list">
        {medicines.map((medicine) => (
          <CheckField
            key={medicine.id}
            checked={includedIds.includes(medicine.id)}
            onChange={() => onToggle(medicine.id)}
          >
            <strong>{readMedicineName(medicine.displayName).title}</strong>
            <span className="small block">{describe(medicine)}</span>
          </CheckField>
        ))}
      </div>
    </section>
  );
}
