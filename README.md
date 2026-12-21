# MediMate

**Medication Management and Family Care Coordination**

[![Tests](https://github.com/faraaz1027-cloud/MediMate/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/faraaz1027-cloud/MediMate/actions/workflows/verify.yml)

People who take several medicines forget doses, run out of tablets and lose their
prescriptions. Family members want to help, but cannot see what is happening. MediMate keeps
prescriptions, doses, stock, refills and reports in one place, for the patient and the people
who care for them.

A student project for CSE471, Section 01, Fall 2026. Use made-up details only. It does not
replace a doctor or pharmacist.

| Today | Reports, in dark mode |
|---|---|
| ![The doses of today, with reminders beside them](docs/images/today.jpg) | ![A chart of the doses, a PDF button and health notes](docs/images/reports-dark.jpg) |

## Features

| | Feature | What it does | Made by |
|---|---|---|---|
| A1 | [Prescriptions](docs/guide/A1_PRESCRIPTIONS.md) | Reads a photo or typed text. A person checks it before it counts | Sadat |
| A2 | [Schedules](docs/guide/A2_SCHEDULES.md) | Turns a prescription into dose times | Sadat |
| A3 | [Stock and refill lists](docs/guide/A3_STOCK.md) | Counts tablets, warns when few are left, lists what to buy | Sadat |
| A4 | [Pharmacies](docs/guide/A4_PHARMACIES.md) | Finds pharmacies nearby and asks someone to collect | Sadat |
| B1 | [My cabinet](docs/guide/B1_CABINET.md) | The list of medicines at home, with a search | Faraaz |
| B2 | [Label information](docs/guide/B2_LABEL_INFO.md) | Shows the official label text of a medicine | Faraaz |
| B3 | [Ingredient check](docs/guide/B3_INGREDIENT_CHECK.md) | Finds the same ingredient in two medicines | Faraaz |
| B4 | [Ask](docs/guide/B4_ASK.md) | Answers questions from the labels, with optional AI | Faraaz |
| C1 | [Tasks](docs/guide/C1_TASKS.md) | Shares work between caregivers | Sahir |
| C2 | [Doses](docs/guide/C2_DOSES.md) | Records taken and skipped doses, and sends reminders | Sahir |
| C3 | [Missed doses](docs/guide/C3_MISSED_DOSES.md) | Asks a caregiver to check when a dose is not recorded | Sahir |
| C4 | [Reports](docs/guide/C4_REPORTS.md) | A chart and a PDF for the doctor | Sahir |

## Team

| Member | Features | GitHub |
|---|---|---|
| Ihfaz Rashid Sadat | A1 to A4 | [@sadat-1234](https://github.com/sadat-1234) |
| Faraaz Jamil Chowdhury | B1 to B4 | [@faraaz1027-cloud](https://github.com/faraaz1027-cloud) |
| Sahir Jawad Chowdhury | C1 to C4 | [@Sahirsmf](https://github.com/Sahirsmf) |

## Built with

- **Website:** React, Vite and plain CSS
- **Server:** Node.js and Express
- **Database:** MongoDB with Mongoose
- **Reading photos:** Tesseract.js, in the browser
- **Outside services:** RxNorm, openFDA, OpenStreetMap (Overpass), Telegram and Groq. Telegram
  and Groq are optional

## Run it

You need [Node.js 24](https://nodejs.org), [MongoDB 7](https://www.mongodb.com/try/download/community)
and Windows PowerShell. Run these from the main folder.

**First time:**

```powershell
npm ci --include=dev
npm run build
```

**Terminal 1, the database.** Leave it open:

```powershell
./scripts/local.ps1 -Mode Mongo
```

**Terminal 2, the server.** The first line is only needed once:

```powershell
./scripts/local.ps1 -Mode Initialize
./scripts/local.ps1 -Mode Server -Port 1499
```

Open <http://127.0.0.1:1499> and create an account.

If PowerShell cannot find MongoDB, set `$env:MONGOMS_SYSTEM_BINARY` to the path of `mongod.exe`.

<details>
<summary><strong>Optional: example data, Telegram and AI answers</strong></summary>

**Example data.** With the server running, this adds a made-up patient and caregiver:

```powershell
npm run seed:demo -- http://127.0.0.1:1499
```

**Telegram messages.** Copy `server/telegram.env.example` to `server/.env.telegram.local` and
fill in your own bot. Start the server with `-EnableTelegram`, and in a third terminal run:

```powershell
./scripts/local.ps1 -Mode TaskWorker -EnableTelegram
```

**AI answers in Ask.** Put `GROQ_API_KEY=your-key` in `server/.env.groq.local`. Without a key,
Ask still shows label text.

Git ignores both private files. Never commit a key.

</details>

## Test it

```powershell
npm ci --prefix verification/step18
npm run lint
npm run verify
```

`verify` builds the app and runs all server tests and the interface test, on a temporary
database. GitHub runs the same checks on every pull request.

## Where things are

```text
client/         the website (React)
  src/features/   one folder for each feature
  src/shared/     buttons, fields and other shared parts
  src/styles/     colours and layout
server/         the API and background jobs (Express)
  features/       one folder for each feature, with the same names as in the client
  core/           sign-in, access, database and saving
  test/           server tests
docs/           guides, reference and project history
verification/   test runners, and checks from each course step
scripts/        start, seed and check the project
postman/        requests to try the API by hand
design/         the first screen designs
```

**New here?** Read [Start here](docs/guide/START_HERE.md), then
[How to change things](docs/guide/HOW_TO_CHANGE_THINGS.md). All documents are listed in
[docs](docs/README.md).

## Work on it

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work together, and
[CHANGELOG.md](CHANGELOG.md) for what changed.
