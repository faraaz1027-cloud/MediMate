# A3 Stock and refill lists

Owner: Sadat.

**What it does.** Counts each medicine, subtracts every dose that is recorded as taken,
warns when it runs low, and keeps lists of what to buy.

## Files, in reading order

| Client (`client/src/features/stock`) | Job |
|---|---|
| `StockPage.jsx`, `StockList.jsx`, `StockStatus.jsx` | All medicines with their count |
| `StockDetails.jsx`, `StockDuration.jsx` | One medicine, and how long it lasts |
| `FirstCountForm.jsx` | Count for the first time |
| `RefillForm.jsx`, `CorrectCountForm.jsx`, `LowStockForm.jsx` | The three short forms |
| `StockForm.jsx` | The frame that those three share |
| `UncountedDoses.jsx` | Taken doses that still have to be subtracted |
| `StockHistory.jsx` | Every change of the count |
| `RefillListsPage.jsx`, `RefillList.jsx`, `BuyAmountForm.jsx` | What to buy |

| Server | Job |
|---|---|
| `server/features/stock/routes.js` | Web addresses for the stock of one medicine |
| `server/features/stock/refill-lists.js` | Web addresses for the refill lists |
| `server/features/stock/ledger.js` | The sums: adds one line to the stock history and changes the count |
| `server/features/stock/duration.js` | How long the stock lasts |
| `server/features/stock/rules.js` | Limits, and reading an amount |
| `server/features/stock/find-stock.js` | Finds a medicine and its count |
| `server/features/stock/models.js` | What is saved in the database |

**Saved in:** `InventorySettings` (unit, warning and count), `StockTransaction` (history) and
`RefillList`.

## To change this, open that

| Change | File |
|---|---|
| The units | `client/src/shared/units.js` and `UNITS` in `server/features/prescriptions/rules.js` |
| When a medicine is "low" | `lowStock` in `describeStock`, in `routes.js`. The refill list uses `lowStock` in `server/core/database.js` |
| The words in the history | `reasonNames` in `StockHistory.jsx` |
| How the duration is described | `StockDuration.jsx` |

## Questions you may get

- **Why does a correction ask for the new count?** People count what is there. The app works out the difference, and the server saves that difference with the reason.
- **Can a dose be subtracted twice?** No. Each dose has its own key in the history, so a second one is refused.
- **Why are some doses not subtracted by themselves?** They were taken before the first count, the count was too low, or the units differ. The person decides: **Subtract**, or **My count already includes these**.
- **What does "My count already includes these" do?** It marks the doses on the screen as `already_counted`. The count does not change, because the person counted after taking them. See `markAsCounted` in `routes.js`.
- **Why does finishing a refill list not change the stock?** Collecting a medicine does not show how much arrived. Record the refill separately.
