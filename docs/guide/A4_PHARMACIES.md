# A4 Pharmacies

Owner: Sadat. Outside service: Overpass, which searches OpenStreetMap.

**What it does.** Finds pharmacies near a place, keeps one as the preferred pharmacy, and
asks someone in the care team to collect a refill list.

## Files, in reading order

| Client (`client/src/features/pharmacies`) | Job |
|---|---|
| `PharmaciesPage.jsx` | The page: preferred pharmacy, search and results |
| `SearchArea.jsx` | This device's location or typed coordinates, and the distance |
| `PharmacyCard.jsx` | One result. The arrow opens its details |
| `PlaceDetails.jsx` | Address, phone, hours and map. Care team uses it too |
| `PreferredPharmacy.jsx` | The saved pharmacy |
| `MapCredit.jsx` | The notice that OpenStreetMap requires |
| `AssignCollection.jsx` | Ask someone to collect. It opens from a refill list (A3) |

| Server | Job |
|---|---|
| `server/features/pharmacies/routes.js` | All web addresses for A4 |
| `server/features/pharmacies/overpass.js` | Asks the map service, and remembers answers for 5 minutes |
| `server/features/pharmacies/selection-code.js` | Makes the code that proves a result is real |
| `server/features/pharmacies/rules.js` | Limits for the distance and the place |
| `server/features/pharmacies/models.js` | What is saved in the database |

**Saved in:** `PharmacyPreference`, and a `Task` that is linked to the `RefillList`.

## To change this, open that

| Change | File |
|---|---|
| The distances | `distanceOptions` in `SearchArea.jsx`. The server allows 100 to 5,000 metres |
| The filters above the results | `filterOptions` in `PharmaciesPage.jsx` |
| How many results there are (20) | `ordered.slice(0, 20)` in `overpass.js` |

## Questions you may get

- **What leaves the app?** The place, to within about 10 metres, and the distance. No name, medicine or account. Nothing is sent before **Search** is pressed.
- **Why are some details missing?** Volunteers make the map. What it does not know is left out.
- **Does a result mean that the medicine is there?** No. The page says to call first.
- **What happens when the map service is busy?** Two other servers are tried. If all fail, an error is shown. It never looks like "no pharmacies".
- **Why must old details be saved again before asking someone to collect?** After a day, the phone number or hours may be wrong.
