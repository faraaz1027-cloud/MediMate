# MediMate current readiness repair

Updated 22 November 2026 (Asia/Dhaka). This dated addendum records the latest local work without rewriting historical audit, Step 40, or Assignment 03 evidence.

## Scope

Local completion comes first. Vercel deployment is deferred until afterward. C5 work and assessment are out of the current scope; its existing implementation and ownership remain intact. The deadline is omitted. Use the two previously supplied sample reports for structure, without treating their example content as MediMate requirements.

## Changes and checks

- Navigation buttons now retain their visible text as accessible names. While session state loads, the patient/navigation rows remain hidden disabled controls so the layout does not jump; resolved permissions still control actual navigation.
- Vite emits gzip sidecars for public JS/CSS bundles, and Express negotiates gzip only for hashed public assets. API routes and ranged/identity requests remain on the ordinary path. The focused static-asset test checks decoded content, byte reduction, `Vary`, content type, identity/range behavior, and API exclusion.
- The measured public JS transfer fell from 396,956 bytes to 112,205 bytes (about 72% smaller); the decoded resource remains unchanged.
- Two comparable local mobile Lighthouse runs measured performance 97, LCP 2,564.248/2,560.791 ms, CLS 0.036289. Desktop measured performance 100, LCP 572.455 ms, CLS 0.021442. The illustrative 2,500 ms mobile LCP target remains slightly unmet. These are authenticated synthetic A1 production-build proxy measurements, not device or hosted deployment results.
- A fresh `npm run verify` passed the production build, all 190 backend tests (zero failures or skips), and compiled UI integration. `git diff --check` passed. Evidence: [verification log](evidence/readiness-local-priority-20261122/evidence/verify.txt), [verification summary](evidence/readiness-local-priority-20261122/evidence/verify-summary.json), and [Lighthouse results](evidence/readiness-local-priority-20261122/FINAL_SUMMARY.md).
- The original member app/database on ports 1212 and 27028 were offline. A separate isolated audit replica was then successfully started from the locally available MongoDB 7.0.24 binary on its ephemeral replica port 59337, with audit API port 52344 and proxy port 5173. The persistent user database remained untouched.
- Native Chrome on the isolated 5173 origin showed the synthetic prescriptions and B1 medicine-cabinet screens at a responsive 380px viewport. DevTools Console showed 0 messages. Network showed the CSRF, session, prescription and cabinet GET requests at HTTP 200 (5 visible of 16 requests total). No records were modified. Evidence: [native browser check](evidence/readiness-local-priority-20261122/evidence/native-browser-check.json). No screenshot/HAR was saved locally.
- Fresh live provider checks in the same isolated synthetic session: RxNorm search returned 50 candidates with HTTP 200 in 1,836ms; Overpass pharmacy returned 503 in 517ms; Overpass hospital returned 503 in 169ms. No provider outage was replaced with fixture success. The successful RxNorm result does not establish a clinical match or suitability.
- The navigation row extends beyond the initial visible area at 380px. Whether horizontal scrolling and keyboard navigation expose all tabs was not verified; this remains a UI follow-up rather than a confirmed defect. Route-by-route workflows and mutating operations were not exercised.
- The isolated MongoDB start initially failed because the sandbox denied loopback sockets (`EACCES`). After loopback permission was granted, it started successfully using the existing local binary; no internet download was required.
- Separate live pharmacy/hospital upstream calls returned 503 (pharmacy timeout; hospital upstream 502). These results did not establish an application parser/configuration defect. No retry loop, fallback endpoint, timeout increase, or fabricated success was introduced.

## Remaining readiness gates

Successful live A4 save/reload/task flow, C1–C4 genuine recipient/consent/worker evidence, member live-edit/demonstration evidence, broader browser interaction/focus/Console/Network checks, full-page Word render review, and final submission-format review remain open. C5 stays deferred. A fresh release candidate has not been rebuilt from the current dirty tree. The earlier release candidate predates gzip delivery and is not current.

The prior statement that Chrome access was blocked is superseded by the isolated native page observation above; its earlier denial applied to an unrelated page before the user authorized inspection. The canonical member app remains offline; isolated browser checks ran on separate ports and were gracefully stopped, as recorded in [audit cleanup evidence](evidence/readiness-local-priority-20261122/evidence/audit-cleanup.json). Microsoft Word opened to its unlicensed start screen; no report was opened or rendered. No commit, push, merge, deployment, coursework submission, purchase, or recipient notice occurred. All source changes remain local and uncommitted on `feature/complete-project-review`, based on `66313891c3805fef84a81ec4c19c3ea9e9aa6692`.
