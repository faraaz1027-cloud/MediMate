# Checks

`npm run verify` uses only `step18`. The folder names are the course steps in which each check
was made.

| Folder | What it does | Still used |
|---|---|---|
| `step18` | Runs all server tests (`api.mjs`) and the interface test (`run.mjs`) | Yes, on every pull request |
| `step24`, `step26`, `step27` | Example data that the tests share | Yes |
| `step29` | A demonstration on temporary data: `npm run demo:module2` | Yes |
| `step42` | The practice change for each member before the viva | Yes |
| `module1` | Checks for the Module 1 submission: `npm run verify:module1` | When needed |
| `step31`, `step32` | Small checks against the real map and medicine services | When needed |
| `assignment03*` | Database setup used by `scripts/local.ps1`, and the Assignment 3 runners | `assignment03-init-replica.mjs` only |
| `step37` to `step41`, `step43` | Made the reports and packages of those steps | No. They expect the older code |
