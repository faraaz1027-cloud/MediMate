// Two small helpers of the website that make official texts easier to read.
// They are tested here, because they must never change the meaning of a text.
import assert from "node:assert/strict";
import test from "node:test";
import { explainUsName } from "../../client/src/features/cabinet/medicineNames.js";
import { hideOwnTitle } from "../../client/src/features/label-info/labelSections.js";

test("the own title of a label text is left out, and the other words stay", () => {
  const examples = [
    ["purpose", "Purpose Pain reliever", "Pain reliever"],
    ["purpose", "Purposes Cough suppressant", "Cough suppressant"],
    [
      "indications_and_usage",
      "Uses temporarily relieves",
      "temporarily relieves",
    ],
    ["indications_and_usage", "Use • treats heartburn", "• treats heartburn"],
    ["indications_and_usage", "Use(s) treats heartburn", "treats heartburn"],
    ["indications_and_usage", "1 INDICATIONS & USAGE Adults", "Adults"],
    ["contraindications", "CONTRAINDICATIONS SECTION Allergy", "Allergy"],
    ["warnings", "Warnings Liver warning: Severe", "Liver warning: Severe"],
    ["warnings_and_cautions", "5 WARNINGS AND PRECAUTIONS Rash", "Rash"],
    [
      "active_ingredient",
      "Active ingredient (in each tablet) A 5 mg",
      "(in each tablet) A 5 mg",
    ],
  ];
  for (const [key, text, expected] of examples) {
    assert.equal(hideOwnTitle(key, text), expected);
  }
});

test("a text without its own title does not change", () => {
  const examples = [
    ["purpose", "Pain reliever"],
    ["purpose", "Purpose of this medicine is to lower fever"],
    ["indications_and_usage", "Use only as directed by a doctor"],
    ["warnings", "Warnings"],
    ["warnings", "Do not use with other medicines"],
    ["boxed_warning", "WARNING: LACTIC ACIDOSIS"],
    ["dosage_forms_and_strengths", "500 mg tablets are white"],
    ["storage_and_handling", "Store at 20°C"],
  ];
  for (const [key, text] of examples) {
    assert.equal(hideOwnTitle(key, text), text);
  }
});

test("a search with a name that differs in the US gets an explanation", () => {
  const expected =
    "Paracetamol is called acetaminophen in the US. It is the same medicine.";
  assert.equal(explainUsName("paracetamol"), expected);
  assert.equal(explainUsName("Acetaminophen 500"), expected);
  assert.match(explainUsName("salbutamol"), /albuterol/);
  assert.equal(explainUsName("ibuprofen"), "");
});
