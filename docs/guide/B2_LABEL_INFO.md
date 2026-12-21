# B2 Label information

Owner: Faraaz. Outside service: openFDA, the public label data of the US FDA.

**What it does.** Finds official labels for a medicine, lets the person choose the one
that matches their package, and shows its exact text. A private note sits beside it.

## Files, in reading order

| Client (`client/src/features/label-info`) | Job |
|---|---|
| `LabelPage.jsx` | Chooses the medicine, and shows the label or the choice |
| `ChooseLabel.jsx` | The list of labels, the preview and **Save label** |
| `SavedLabel.jsx` | The saved label, one section at a time |
| `MyNote.jsx` | The private note |
| `labelSections.js` | Plain names for FDA sections, and their order |

| Server (`server/features/label-info`) | Job |
|---|---|
| `routes.js` | All web addresses for B2 |
| `openfda.js` | Talks to openFDA, and checks what comes back |

**Saved in:** `MedicineCard` (the chosen label and the note) and `SourceRecord` (a copy of
the label as it was).

## To change this, open that

| Change | File |
|---|---|
| A section name or the order | `labelSections.js` |
| Show one more FDA section | `passageKeys` in `openfda.js`, then `labelSections.js` |
| Which repeated titles are hidden, such as "Purpose" | `ownTitles` in `labelSections.js` |
| How much long text shows first | `START_LENGTH` in `labelSections.js` |
| Length of the note | `MyNote.jsx` and `routes.js` (`NOTE_MAX_LENGTH`) |

## Questions you may get

- **Why does a typed medicine have no label?** Labels are found by RxNorm number. Matching by name alone could pick the wrong medicine.
- **What is `contentHash` for?** It is a fingerprint of the label. If the label changes between looking and saving, the server stops and asks the person to look again.
- **Is the label text changed?** No. Only a title that the page shows already is left out. Serious warnings are never shortened, and the saved copy stays complete.
- **Why keep a copy?** The label stays readable when openFDA is down, and shows exactly what the person agreed to.
- **What happens when the medicine changes?** The page says "Check this label again". B3 and B4 ignore the label until then.
- **Is the note part of the label?** No. It is saved apart, and removing one keeps the other.
