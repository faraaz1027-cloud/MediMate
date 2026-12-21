# A1 Prescriptions

Owner: Sadat. The photo reader is Tesseract. It runs in the browser.

**What it does.** Copies a paper prescription into the app in three steps: upload, check
details, confirm. Only a confirmed prescription can be used for a schedule.

## Files, in reading order

| Client (`client/src/features/prescriptions`) | Job |
|---|---|
| `PrescriptionsPage.jsx` | Chooses the screen from the address |
| `PrescriptionList.jsx`, `PrescriptionStatus.jsx` | The list, and the status label |
| `AddPrescription.jsx` | Steps 1 and 2 of a new prescription |
| `UploadImage.jsx`, `readImage.js` | Step 1: check the photo and read its text |
| `prescriptionOcr.js` | Finds medicines in the text |
| `DetailsForm.jsx`, `MedicineCard.jsx` | Step 2: the form, one card for each medicine |
| `PrescriptionDetails.jsx`, `DraftSteps.jsx` | One saved prescription, and the steps of its draft |
| `ConfirmDetails.jsx` | Step 3: tick every medicine and confirm |
| `ConfirmedPrescription.jsx` | The confirmed version |
| `VersionHistory.jsx`, `ChangeList.jsx` | Earlier versions and what changed |
| `medicineLines.js` | Small helpers for one medicine |
| `limits.js` | Field lengths |

| Server | Job |
|---|---|
| `server/features/prescriptions/routes.js` | All web addresses for A1 |
| `server/features/prescriptions/rules.js` | Limits, units, and the checks of every field |
| `server/features/prescriptions/models.js` | What is saved in the database |

**Saved in:** `Prescription`, `PrescriptionVersion` and `PrescriptionInstruction` (one for
each medicine).

## To change this, open that

| Change | File |
|---|---|
| The length of the title | `TITLE_MAX_LENGTH` in `limits.js`, and in `rules.js` on the server |
| What a medicine needs before it can be confirmed | `getOpenPoints` in `medicineLines.js`, and `checkComplete` in `rules.js` on the server |
| The fields of one medicine | `MedicineCard.jsx` |
| The names of the steps | `steps.js` |
| How text becomes medicines | `prescriptionOcr.js` |

## Questions you may get

- **What does confirming mean?** A person says that the copy matches the paper. It is not a medical check.
- **Where is the photo read?** In the browser. Only the text, the file name and its size are saved. The reader itself is downloaded the first time.
- **Why tick each medicine again in step 3?** The server refuses a confirmation when one tick is missing.
- **Why does a photo's medicine start with "I still need to check this medicine"?** The reader can make mistakes. A typed medicine starts without it.
- **Why can a confirmed version not be edited?** Schedules and doses refer to it. **Change** makes a new draft, and the old version stays.
- **Why do line numbers never get used twice?** Two versions are compared by line number. Using a number again would compare two different medicines.
- **Why does the form offer "Add to my cabinet"?** Every dose must point to a medicine in the cabinet, so that stock, labels and ingredients belong to it. The button (`client/src/features/cabinet/AddToCabinet.jsx`) adds the medicine as written on the prescription, and links it at once. When the cabinet already has that name, it offers that medicine instead, so it is never saved twice.
