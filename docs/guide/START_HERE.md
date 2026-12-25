# Start here

This guide helps you find, understand and change the code. Every feature has one folder in
the client and one in the server, with the same name.

## Run it

Use separate terminals, from the `MediMate-A3` folder:

```powershell
.\Start-MediMate.ps1 -Mode Mongo
```

```powershell
.\Start-MediMate.ps1 -Mode Server -Port 1205
```

Then open http://127.0.0.1:1205. After changing anything in `client`, build again from
the `Source` folder and refresh the page:

```powershell
npm run build
```

After changing anything in `server`, stop the server with Ctrl+C and start it again.

The server also sends reminders, finds missed doses, and connects Telegram accounts when a bot
is set up. You do not need a second program for that any more. With `RUN_BACKGROUND_JOBS=false` it only answers requests.

## Where things are

```text
client/src/
  app/        sign in, menu, page addresses
  shared/     buttons, messages, loading and saving
  styles/     tokens.css holds every colour, light and dark
  features/   one folder per feature

server/
  index.js    starts everything
  http-app.js the website and the API on one address
  core/       what all features share: sign-in, access, database, saving
  features/   one folder per feature, with the same names as in the client
  workers/    jobs that run by themselves: reminders, missed doses, Telegram
```

In every server feature folder, read the files in this order:

| File | What is in it |
|---|---|
| `models.js` | What is saved in the database |
| `rules.js` | Limits and allowed values. Most small changes are here |
| `routes.js` | The web addresses. Titles such as `// --- Confirm ---` divide it |
| Other files | One job each. The first lines say which |

| Feature | Folder name | Guide |
|---|---|---|
| A1 Prescriptions | `prescriptions` | [A1](A1_PRESCRIPTIONS.md) |
| A2 Schedules | `schedules` | [A2](A2_SCHEDULES.md) |
| A3 Stock and refill lists | `stock` | [A3](A3_STOCK.md) |
| A4 Pharmacies | `pharmacies` | [A4](A4_PHARMACIES.md) |
| B1 My cabinet | `cabinet` | [B1](B1_CABINET.md) |
| B2 Label information | `label-info` | [B2](B2_LABEL_INFO.md) |
| B3 Ingredient check | `ingredient-check` | [B3](B3_INGREDIENT_CHECK.md) |
| B4 Ask | `ask` | [B4](B4_ASK.md) |
| C1 Tasks | `tasks` | [C1](C1_TASKS.md) |
| C2 Doses | `doses` | [C2](C2_DOSES.md) |
| C3 Missed doses | `missed-doses` | [C3](C3_MISSED_DOSES.md) |
| C4 Reports | `reports` | [C4](C4_REPORTS.md) |
| Profile, patients and caregiver access | `account` | Shared by all three |

To make a change, see [How to change things](HOW_TO_CHANGE_THINGS.md).

## Follow one request

You press **Add to cabinet** in B1. This is what happens:

1. `CheckMedicine.jsx` calls `save("POST", path, {...})`.
2. `shared/useSave.js` gives the request a one-time key, so a double press saves once.
3. `app/useSession.js` adds the security token and sends it with `request.js`.
4. `server/core/sessions.js` checks who you are. `requirePermission`, from `server/core/access.js`, checks that you may edit this cabinet.
5. `server/features/cabinet/routes.js` finds the matching `patient.post(...)`. It checks the fields, using the limits in `rules.js`.
6. It asks RxNorm for the official name, so nobody can fake it.
7. `saveOnce` opens a database transaction. The medicine, its source and its history are saved together, or not at all.
8. The answer goes back, the page shows "was added to your cabinet", and the list loads again.

## Words you will see

| Word | Meaning |
|---|---|
| `saveOnce` | Saves safely, even if the same request arrives twice |
| `revision` | How many times a record has changed. Stops two people overwriting each other |
| `dbSession` | The current database transaction |
| `stopWithError` | Stops and sends a clear error to the browser |
| `toPublic` | Turns a database record into plain data for the browser |
| `core` | The shared helpers that every server feature receives |
| `findPage` | Loads a list one page at a time |
| `rules.js` | The limits of a feature |
| worker | A job that the server does by itself, again and again |

## Check your work

```powershell
npm run format
```

```powershell
npm run lint
```

```powershell
npm run verify
```

`verify` builds the app and runs every test. It needs MongoDB 7: either let it download
one, or set `MONGOMS_SYSTEM_BINARY` to your `mongod` file.
