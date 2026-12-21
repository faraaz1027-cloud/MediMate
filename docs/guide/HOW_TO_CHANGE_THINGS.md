# How to change things

Recipes for the usual kinds of task. Examples use B1, because it has every part.
After each change, build, look at the page in light and dark, and run the tests.

## 1. Change a word, label or message

Search the `client/src/features` folder for the words you see on the page. Error
messages from the server are in `server/features/<feature>/routes.js`.

## 2. Change a colour

Open `client/src/styles/tokens.css`. Change the light value under `:root`, **and** the
dark value under `:root[data-theme="dark"]`. Never write a colour inside a page.

To put something in the right-hand column of a page, pass it as `side` to `PageColumns`
(`client/src/shared/PageColumns.jsx`). StockDetails.jsx is an example.

## 3. Change a limit

Example: shorten the strength of a medicine from 200 to 80.

1. Client: `STRENGTH_MAX_LENGTH` in `client/src/features/cabinet/limits.js`
2. Server: `STRENGTH_MAX_LENGTH` in `server/features/cabinet/rules.js`
3. Database: `strengthText` under `"CabinetItem"` in `server/features/cabinet/models.js`:
   `strengthText: { type: String, maxlength: 80 },`

Why all three? The client helps the person while typing. The server is the real guard,
because anyone can send a request without the page. The model is a last safety net for
new records. It does not check updates, and it does not shorten old records.

## 4. Add a new field

Example: an expiry date for a medicine.

1. **Database:** add `expiresOn: String,` under `"CabinetItem"` in `server/features/cabinet/models.js`.
2. **Server, create:** in `cabinet/routes.js`, add `"expiresOn"` to the allowed fields of `patient.post("/cabinet-items"`, check it, and put it in `fields`.
3. **Server, edit:** add it to `editable` in `patient.patch`, and to `readChanges`.
4. **Client, forms:** add a `<Field>` in `ManualMedicine.jsx`, `CheckMedicine.jsx` and `EditMedicine.jsx`, and send it in `save(...)`.
5. **Client, show it:** add a `<dt>` and `<dd>` in `MedicineDetails.jsx`.
6. **Test:** add a case to `server/test/cabinet.test.js`: a good date, a bad date and no date.

Old medicines have no expiry date, so always handle an empty value.

## 5. Add a filter

Example: show only medicines typed by hand.

1. The server already accepts `entryType=manual`. If yours is new, add its name to `checkQuery(req, [...])` and use it in `filter`.
2. In `CabinetList.jsx`, add a `useState` and a `<FilterChips>`, like the status filter.
3. Add it to `query`. The list loads again by itself when the address changes.

## 6. Add a status or option

Example: a new use status, "on hold".

1. Add it to `USE_STATUSES` in `cabinet/rules.js`.
2. Add it to the `<select>` in `EditMedicine.jsx`, to `statusNames` in `MedicineDetails.jsx`, and to `statusOptions` in `CabinetList.jsx`.

## 7. Add a button with a new address

1. **Server:** copy a short route in the same `routes.js`, such as `/archive`. Keep `csrf`, `requirePermission(...)` and `saveOnce(...)`.
2. **Client:** call `save("POST", path, {...})` from `useSave`, then `showMessage(...)` and `reload()`.
3. Choose the button's `kind` by meaning: `go`, `save`, `secondary`, `caution`, `delete` or `quiet`.

## 8. Change what comes from an outside service

| Service | File |
|---|---|
| RxNorm | `server/features/cabinet/rxnorm.js` |
| openFDA | `server/features/label-info/openfda.js` |
| Groq | `server/features/ask/groq.js` |
| OpenStreetMap (Overpass) | `server/features/pharmacies/overpass.js` |
| Telegram | `server/core/telegram.js` |

RxNorm and openFDA share `server/core/web-reader.js`, which waits between questions and
remembers answers.

Tests never use the real service. They pass in a pretend `fetchImpl`, so add your new
field to the pretend answer as well.

## 9. Show or ask for a date

Use `client/src/shared/dates.js`. Never show a saved time as it is, because it is in UTC.

| You want | Use |
|---|---|
| "17 Dec 2026, 6:00 AM" | `formatDateTime(value)` |
| "17 Dec 2026" | `formatDate(value)` |
| A date field and a time field | `<DateTimeFields>`, then `toUtc(value)` before saving |

## 10. Practice for the exam

The first exercise is recipe 3, and every feature has the same three files for it. Try it on
your own feature, and undo it afterwards.

| Who | Change from 200 to 80 | Files |
|---|---|---|
| Sadat | Prescription title: `TITLE_MAX_LENGTH`, and `title` under `"Prescription"` | `prescriptions`: `limits.js`, `rules.js`, `models.js` |
| Faraaz | Strength: `STRENGTH_MAX_LENGTH`, and `strengthText` under `"CabinetItem"` | `cabinet`: the same three |
| Sahir | Task title: `TITLE_MAX_LENGTH`, and `title` under `"Task"` | `tasks`: the same three |

## 11. Find an error

1. Press F12 and open **Network**. Press the button again and click the red request.
2. **Payload** shows what was sent. **Response** shows the error code and message.
3. Search the server folder for that message. It leads to the exact check.
4. Nothing in Network? Look at **Console**. The problem is in the client.

| Code | Meaning |
|---|---|
| 401 | Not signed in, or signed in too long ago |
| 403 | Not allowed for this person |
| 404 | Not found, or it belongs to another patient |
| 409 | The record changed since you opened it |
| 422 | A field is wrong. `fields` says which one |
| 429 | Too many requests |
| 503 | An outside service or the database is not available |
