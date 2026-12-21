# B1 My cabinet

Owner: Faraaz. Outside service: RxNorm, the US medicine list.

**What it does.** Find a medicine, check it against the package, and keep it in the
cabinet. Medicines that are not in RxNorm can be typed by hand.

## Files, in reading order

| Client (`client/src/features/cabinet`) | Job |
|---|---|
| `CabinetPage.jsx` | Chooses the screen from the address |
| `CabinetList.jsx` | The list, search box and status filter |
| `AddMedicine.jsx` | Search, filters and results |
| `CheckMedicine.jsx` | The box beside the results, with **Add to cabinet** |
| `ManualMedicine.jsx` | Add a medicine by hand |
| `AddToCabinet.jsx` | The one-press button in A1 and A2 that adds a medicine from a prescription |
| `MedicineDetails.jsx`, `EditMedicine.jsx`, `MedicineHistory.jsx` | One medicine |
| `medicineNames.js` | Turns long RxNorm names into a title and details |
| `limits.js` | Field lengths |

| Server (`server/features/cabinet`) | Job |
|---|---|
| `routes.js` | All web addresses for B1 |
| `rules.js` | Limits, statuses and search filters |
| `rxnorm.js` | Talks to RxNorm, and remembers answers for 12 hours |

**Saved in:** `CabinetItem`, `CabinetRevision` (history) and `SourceRecord` (what RxNorm
said). The models are in `server/features/cabinet/models.js`.

## To change this, open that

| Change | File |
|---|---|
| Form filters, such as Tablet | `rules.js` (`FORM_FILTERS`) and `AddMedicine.jsx` (`formOptions`) |
| The order of search results | `rxnorm.js`, the `sortByMatch` function |
| The line "Paracetamol is called acetaminophen in the US" | `usNames` in `medicineNames.js` |
| What happens when nothing is found | `AddMedicine.jsx`, `ResultList` |
| Statuses | `rules.js` and `EditMedicine.jsx` |

## Questions you may get

- **Why must the person tick the box?** The app finds products with similar names. Only the person can see the package.
- **Why does the server ask RxNorm again when saving?** The browser could send any name. The server saves only what RxNorm says.
- **Why can the RxNorm name not be edited?** It would no longer match its source. Strength and form can be corrected.
- **Why does "Napa" find nothing?** RxNorm is a US list. The page suggests the generic name, such as paracetamol.
- **What does Remove do?** It hides the medicine. The record stays, because prescriptions and doses refer to it.
