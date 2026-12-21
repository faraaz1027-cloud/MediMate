# B3 Ingredient check

Owner: Faraaz. Outside service: RxNorm, for ingredient lists.

**What it does.** Compares medicines and shows when two contain the same ingredient. It
is not a full interaction check, and the page says so.

## Files, in reading order

| Client (`client/src/features/ingredient-check`) | Job |
|---|---|
| `IngredientCheckPage.jsx` | Choose medicines and press Compare |
| `ConfirmIngredients.jsx` | Confirm ingredient lists, all in one box |
| `CheckResult.jsx` | The result, its sources and the review note |
| `RecentChecks.jsx` | The newest three |
| `AllChecks.jsx` | The full history, 20 at a time |
| `results.js` | Words and colours for each result |

| Server (`server/features/ingredient-check`) | Job |
|---|---|
| `routes.js` | All web addresses for B3 |
| `rules.js` | How a result is decided, and which checks are "recent" |
| `medicine-facts.js` | What is known about a medicine. B4 uses it too |

**Saved in:** `IngredientConfirmation` and `IngredientReview`.

## How a result is decided

This is `decideResult` in `rules.js`, in this order:

1. Any medicine without a confirmed list: **Not enough information** (amber)
2. An ingredient in two or more medicines: **Same ingredient** (red)
3. Otherwise: **No match found** (blue)

## To change this, open that

| Change | File |
|---|---|
| Words or colours of a result | `results.js` |
| How many recent checks show | `RECENT_CHECKS` in `rules.js` |
| How many medicines can be compared | `MEDICINES_MAX` in `rules.js` and `IngredientCheckPage.jsx` |

## Questions you may get

- **Why is "No match found" not green?** Green would look like "safe". Two medicines can be dangerous together without sharing an ingredient.
- **Why confirm ingredients?** The list comes from RxNorm. Only the person can compare it with the package.
- **Why do old checks never change?** Each one keeps a copy of the facts at that time. If a medicine changes, the page offers **Check again**.
- **Why do repeated checks show once?** `keepNewestPerGroup` keeps the newest check for each group of medicines. The others stay under "See all checks".
