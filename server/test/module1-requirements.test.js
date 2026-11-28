import test from "node:test";
import assert from "node:assert/strict";
import { createRxNorm } from "../v1/rxnorm.js";
import {
  parsePrescriptionText,
  nextLineNumber,
  numberAgainst,
} from "../../client/src/prescriptionOcr.js";

test("A1 OCR text fills name, strength, quantity and instructions, all needing review", () => {
  const lines = parsePrescriptionText(
    "PRESCRIPTION (SYNTHETIC DEMO)\n1. Metformin 500 mg - Take 1 tablet twice daily for 30 days\n2) Tab. Amlodipine 5mg\nTake one tablet at night\nPatient age 40",
  );
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], {
    lineNumber: 1,
    medicineText: "Metformin",
    strengthText: "500 mg",
    instructionsText: "Take 1 tablet twice daily for 30 days",
    doseQuantity: "1",
    doseUnit: "tablet",
    frequencyText: "twice daily",
    durationText: "30 days",
    clarificationRequired: true,
  });
  assert.equal(lines[1].medicineText, "Amlodipine");
  assert.equal(lines[1].instructionsText, "Take one tablet at night");
  assert.equal(lines[1].doseQuantity, "1");
  assert.equal(lines[1].durationText, "");
});

test("A1 OCR never invents values from unclear text", () => {
  assert.deepEqual(parsePrescriptionText(""), []);
  assert.deepEqual(parsePrescriptionText("~~ ###\nTake 500 mg daily"), []);
  const [line] = parsePrescriptionText("Napa 500 mg 1+0+1");
  assert.equal(line.doseQuantity, "");
  assert.equal(line.doseUnit, "");
  assert.equal(line.frequencyText, "1+0+1");
});

test("A1 OCR handles common printed layouts without wrong values", () => {
  const read = (text) =>
    parsePrescriptionText(text).map((x) => [
      x.medicineText,
      x.strengthText,
      x.doseQuantity,
      x.frequencyText,
      x.instructionsText,
    ]);
  assert.deepEqual(
    read("Co-amoxiclav 500mg+125mg three times daily for 7 days"),
    [["Co-amoxiclav", "500mg+125mg", "", "three times daily", "three times daily for 7 days"]],
  );
  assert.equal(read("Augmentin 875/125 mg twice daily")[0][1], "875/125 mg");
  assert.equal(read("Syp. Napa 120 mg/5 ml - 1+1+1")[0][1], "120 mg/5 ml");
  assert.deepEqual(read("Dr. Rahman, Reg 12345\nBlood sugar 180 mg/dl"), []);
  assert.deepEqual(read("Fasting glucose 110 mg\nSerum value 12 mg/dl"), []);
  assert.deepEqual(read("Tab Ace 500 mg\n1 tablet every 8 hours"), [
    ["Ace", "500 mg", "1", "every 8 hours", "1 tablet every 8 hours"],
  ]);
  assert.equal(read("Amlodipine - 5 mg once daily")[0][0], "Amlodipine");
  assert.deepEqual(read("Metformin (500 mg) twice daily"), [
    ["Metformin", "500 mg", "", "twice daily", "twice daily"],
  ]);
  assert.equal(read("Vitamin D3 40000 IU once weekly")[0][0], "Vitamin D3");
  assert.deepEqual(read("Tab. Losartan 50\n0+0+1 continue"), []);
});

test("A1 replacement keeps numbers for the same medicine and never reuses removed ones", () => {
  const previous = [
    { lineNumber: 1, medicineText: "Metformin" },
    { lineNumber: 2, medicineText: "Amlodipine" },
  ];
  assert.equal(nextLineNumber([previous[0]], previous), 3);
  assert.deepEqual(
    numberAgainst(
      [{ medicineText: "Atorvastatin" }, { medicineText: "metformin" }],
      previous,
    ).map((line) => [line.lineNumber, line.medicineText]),
    [
      [1, "metformin"],
      [3, "Atorvastatin"],
    ],
  );
});

test("B1 RxNorm details expose ingredients, strengths and forms, or fail explicitly", async () => {
  const concept = (tty, name) => ({ tty, name, suppress: "N", rxcui: "1" });
  const provider = (body) =>
    createRxNorm({ spacingMs: 0, fetchImpl: async () => Response.json(body) });
  const details = await provider({
    relatedGroup: {
      rxcui: null,
      conceptGroup: [
        { tty: "DF", conceptProperties: [concept("DF", "Oral Tablet")] },
        { tty: "IN", conceptProperties: [concept("IN", "acetaminophen")] },
        {
          tty: "SCDC",
          conceptProperties: [concept("SCDC", "acetaminophen 500 MG")],
        },
      ],
    },
  }).details("198440");
  assert.deepEqual(details.ingredients, ["acetaminophen"]);
  assert.deepEqual(details.strengths, ["acetaminophen 500 MG"]);
  assert.deepEqual(details.forms, ["Oral Tablet"]);
  await assert.rejects(
    provider({ relatedGroup: null }).details("198440"),
    (e) => e.code === "RXNORM_UNAVAILABLE",
  );
});
