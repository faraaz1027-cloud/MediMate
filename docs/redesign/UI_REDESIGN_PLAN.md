# MediMate UI redesign and B4 AI plan

Date: 16 December 2026. Status: plan only. No app code has been changed yet.

## Decisions (16 December 2026)

- B4 uses Groq.
- C5 (Emergency SOS) is removed. The other 12 functions are redesigned.
- Pharmacy results are full-width cards, without a map.
- Buttons are coloured by meaning, so Save is easy to tell apart.
- B1 to B4 have their own [detailed plan](B1_TO_B4_PLAN.md), and every request is tracked in the [updates list](UPDATES.md).
- All code becomes cleaner and easier to change before the final week. See the [clean code plan](CLEAN_CODE_PLAN.md).
- The light side menu is the working choice. It gets confirmed on the Figma screens.

## 1. What is wrong today

Measured in the running app (1440 × 900, sample data, 12 doses, 14 pharmacies).

| Your complaint | What I found | Cause |
|---|---|---|
| Too many buttons | Today page: 53 buttons, almost 7,000 px tall | Each dose shows 4 buttons (taken, skipped, snooze, history), even when they cannot be used yet |
| Button colours are poor | Pale cyan buttons have 1.26:1 contrast against the white card. 3:1 is the accessibility minimum for control edges | Every button uses the same `#bdedfd`, so active, disabled, main and minor actions look alike |
| Pharmacies only on the right | Results sit in a 341 px column of a 1,225 px page. 14 results make a list 6,572 px tall | The search is nested inside the second column of Inventory |
| Unneeded lines at the top | "Synthetic demonstration · Project review", "A1 / name" owner lines, a dark banner and a prototype footer on every page | Course labels were left in the product screens |
| Repeated updates and history | Full history or attempt logs open by default in 7 areas: doses, reminders, tasks, Telegram, cabinet, prescriptions/schedules, stock. "Saved" messages stay on screen | No shared rule for messages or history |
| Not practical to use | 12 equal menu items. The app opens on Prescriptions, not on what is due now. Raw times such as `2026-12-16T09:50:35.738Z` and database IDs are shown | Screens follow the feature list, not the user's day |

## 2. Benchmark

Sources read: Medisafe and MyTherapy store pages and websites, and the NHS and GOV.UK
button guidance. The Apple Health and Material snackbar pages did not load usable
text, so nothing here relies on them. App patterns come from published descriptions,
not from hands-on testing.

| Pattern | Source | Use in MediMate |
|---|---|---|
| Confirm a dose with one tap; record taken or skipped | MyTherapy | One "Take" button per due dose; the rest in a "More" menu |
| Few main destinations, with the rest under "More" | Medisafe | 12 menu items become 6 |
| Clean, uncluttered medication log | MyTherapy reviews | One-line dose rows grouped by time |
| Low-stock alerts | Both | A low-stock card on Today that links to Refills |
| Family can see missed doses | Both | Missed doses appear on Today and in Care team |
| Choose dates, then send a report | Medisafe | Reports becomes one short flow |
| One primary button per page; verb-first labels | NHS, GOV.UK | The button rules in section 4 |
| Warning button only on the final, irreversible step | GOV.UK | Solid red only inside confirmation dialogs |

## 3. New structure

The app opens on **Today**. The 12 original functions stay. Only their location changes.

| Menu item | Tabs inside | Functions |
|---|---|---|
| Today | Doses · Missed doses | C2, C3 |
| Medicines | My cabinet · Label information · Ingredient check · Ask | B1, B2, B3, B4 |
| Prescriptions | Prescriptions · Schedules | A1, A2 |
| Refills | Stock · Pharmacies | A3, A4 |
| Care team | Tasks | C1 |
| Reports | Summary and PDF | C4 |

- Account menu (top right): profile, access, Telegram link, reminder settings, dark mode, sign out.
- Phone: bottom bar with Today, Medicines, Refills, Care team, More.
- Each page has its own address, such as `#/refills/pharmacies`, so Back and refresh work.
- The existing permission checks still decide which tabs a caregiver sees.

## 4. Design system

**Colour (light).** Blue stays. Contrast values are measured.

| Token | Value | Use | Contrast |
|---|---|---|---|
| Primary | `#1D5FD1` | Main button, current tab, links | 5.82:1 with white |
| Primary hover | `#174CA8` | Hover and pressed | 7.97:1 with white |
| Soft blue | `#E8F0FD` | Selected menu item, highlights | 6.95:1 with `#174CA8` text |
| Page / card | `#F5F8FC` / `#FFFFFF` | Backgrounds | |
| Ink | `#14213D` | Main text | 15.00:1 on page |
| Muted | `#51607A` | Helper text | 5.97:1 on page |
| Save green | `#15784A` | Save, confirm and Take buttons | 5.50:1 with white |
| Success | `#146C43` on `#E6F4EC` | Taken, done | 5.69:1 |
| Warning | `#8A5200` on `#FDF3E0` | Low stock, missed | 5.80:1 |
| Danger | `#B3261E` | Delete and remove | 6.54:1 with white |

**Colour (dark).** Every screen is designed, built and checked in dark mode too.

| Token | Value | Contrast |
|---|---|---|
| Page / card | `#0E1628` / `#14203A` | |
| Main text | `#EEF3FB` | 14.53:1 on card |
| Helper text | `#A9B8CF` | 8.05:1 on card |
| Primary blue | `#8AB8FF` with dark text | 9.03:1 |
| Save green | `#5CCB93` with dark text | 9.06:1 |
| Control border | `#6F84A8` | 4.27:1 on card |

**Buttons.**

| Type | Look | Rule |
|---|---|---|
| Go | Solid blue | Move forward: Search, Add, Ask, Continue |
| Save | Solid green with a tick | Store something: Save, Confirm, Take |
| Pause | Soft amber | Snooze, pause, skip |
| Secondary | White with a blue-grey border | Cancel, Edit, View |
| Quiet | Text or icon only | Row actions, "View history" |
| More (⋯) | Menu | Edit, archive, remove, skip, snooze |
| Danger | Red outline; solid red in the final confirmation | Delete, remove |

Only one solid button (blue or green) per view, or one per due dose on Today. Each
colour always comes with a clear label, so nobody has to rely on colour alone.

Other rules: Inter for text and Manrope for page titles; text 14–16 px, page title 30 px; 8 px spacing grid;
10 px corners; 44 px minimum touch targets; one SVG icon set; status always shown
with words as well as colour.

**Messages and history.**

1. A successful save shows one short message that disappears after 5 seconds. The new value on screen is the lasting proof.
2. Errors stay next to the field or action until fixed.
3. History is closed by default behind "View history". It opens in a side panel and loads only then.
4. Telegram attempts show one line ("Notice sent"). Details appear only when one fails or is opened.
5. "Refresh" buttons go. Lists reload after a save and when the window regains focus. "Retry" appears only after an error.
6. Dates read "Today, 3:50 PM". IDs, revision numbers and worker heartbeats leave the normal screens.

No stored history is deleted. A1, A2, A3 and C1 require it, so it is only moved out of the way.

## 5. Screen by screen

| Screen | Change |
|---|---|
| Sign in | Logo, two fields, one button. No prototype text |
| Today | Progress ("3 of 12 taken"), overdue first, then upcoming and done. Due rows have "Take" and ⋯. Future rows have no buttons. Low stock and open tasks sit beside the list |
| Missed doses | Short list with one action each; delay setting moves to settings |
| Cabinet | Full-width searchable list. "Add medicine" opens a panel with RxNorm search first and manual entry second. Archive and remove go in ⋯ |
| Label information | Choose a medicine, then read sections as tabs; personal note beside them |
| Ingredient check | Select medicines as chips and compare. "Insufficient information" never looks like "safe" |
| Ask (B4) | Chat-style page; see section 6 |
| Prescriptions | List first. "Add prescription" opens steps: upload or type, review, confirm. Version comparison opens on request |
| Schedules | Plain-language card ("1 tablet, 8:00 AM and 8:00 PM"). Build in steps with a preview |
| Stock | Table with medicine, amount left, days left and status. Row opens a panel with "Record refill" |
| Pharmacies (A4) | Own full-width page; see below |
| Care team | Filter chips (To do, Accepted, Done), one action per task by status, notes in the side panel |
| Reports | Date range, summary chart, "Create PDF", saved exports |

**Pharmacies in detail.** One search bar across the top: "Use my location", distance
(500 m, 1, 2 or 5 km) and "Search". Latitude and longitude move under "Enter
coordinates". Results use the whole width, with a count, sorting by distance and
filters for "Has phone" and "Has hours". Each result is compact: name, distance,
address, hours, Call, Directions and a star to save as preferred. The repeated map
notes appear once. "Assign collection" opens from the saved pharmacy. Listings still
say clearly that they do not confirm medicine availability.

**Labels that stay.** The short medical caution stays, once per page.

**Removing C5.** The SOS screens, emergency inbox, server routes, SOS worker, hospital
search, SOS permissions and SOS tests come out. Records already in the database are
left alone. Git keeps the old code if it is ever needed again. C5 was an extra beyond
the 12 original functions, so Sahir keeps C1 to C4; Sahir should confirm
that faculty does not expect it.

## 6. B4: connect a free AI

**Options checked on the official pages, 16 December 2026**

| Option | Free use | Data | Fit |
|---|---|---|---|
| Groq, `openai/gpt-oss-20b` | The published table shows 10 requests a minute and 100 a day. It is labelled "Developer plan", so confirm the figure in your account | Agreement says inputs are not used for training; not retained by default, with logs up to 30 days for errors or abuse | **Recommended.** Supports strict structured answers |
| Google Gemini Flash | Free models exist; the daily limit shows only in your account | Free-tier content is used to improve Google products and may be read by people | Backup |
| Cloudflare Workers AI | 10,000 neurons a day | Not stated on the page read | Possible, more setup |
| OpenRouter free models | 50 requests a day | Depends on the model's host | Less predictable |
| Local model on this PC | Unlimited | Stays on the PC | Not practical: the graphics card has 2 GB |

Terms to respect: Groq and Google both require users of the API to be 18 or older,
and both rule out using it for medical advice. Groq also says its services are not for
consumer use. B4 therefore stays a label-reading helper for a classroom demo. Any
public launch needs a fresh look at the terms.

The full B4 design, including what is sent, the safety checks and the daily limit, is in
section 6 of the [B1 to B4 plan](B1_TO_B4_PLAN.md).

## 7. Figma

The team file opens with your account (Full seat). I will add a new page, "UI Redesign
v2", and leave the existing pages untouched. It will hold:

1. Colours, text styles, buttons, inputs, badges, dose row, pharmacy card and side panel
2. Desktop: Today, Cabinet, Ask, Prescriptions, Stock, Pharmacies, Care team, Reports
3. Phone: Today, Pharmacies, Ask
4. States: empty, loading, error, message and confirmation

Status: the colour and button guide, Today, Pharmacies and all of B1 to B4 are ready for
review on desktop and phone, each in light and dark, in
[UI Redesign v2](https://www.figma.com/design/1Zy0JqsSdfzL9Lno6GlWbB?node-id=143-2).

You review these screens first. The rest follows the approved look.

## 8. Build order

The redesign and the code clean-up happen together, one feature at a time. The stages
are in section 5 of the [clean code plan](CLEAN_CODE_PLAN.md).

## 9. Risks

- **Teammates' work.** A1–A4 belong to Ihfaz and C1–C4 to Sahir. Their screens change too, and C5 goes, so they should agree and be able to explain the new code in the viva.
- **UI tests.** The main UI test finds buttons by their wording about 490 times. New labels mean updating it. I will change the selectors and keep the checks.
- **Existing uncommitted files.** Six documents and some evidence folders already have unsaved Git changes. I will leave them alone.
- **Free limits can change.** The fallback keeps B4 working if they do.
- **Server rules.** Apart from B4 and removing C5, no API or database change is planned.

## Sources

- [Groq rate limits](https://console.groq.com/docs/rate-limits), [data use](https://console.groq.com/docs/your-data), [agreement](https://console.groq.com/docs/legal/services-agreement), [structured outputs](https://console.groq.com/docs/structured-outputs)
- [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Gemini terms](https://ai.google.dev/gemini-api/terms)
- [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [OpenRouter limits](https://openrouter.ai/docs/api-reference/limits)
- [Medisafe](https://apps.apple.com/us/app/medisafe-medication-management/id573916946), [MyTherapy](https://apps.apple.com/us/app/mytherapy-pill-reminder/id662170995)
- [NHS buttons](https://service-manual.nhs.uk/design-system/components/buttons), [GOV.UK buttons](https://design-system.service.gov.uk/components/button/)
