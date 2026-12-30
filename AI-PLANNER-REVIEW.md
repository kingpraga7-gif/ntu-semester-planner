# AI semester planner — implementation and verification

## What is built

Describe a desired week in a text box, interpret it once using OpenAI, review and edit the resulting rules, then generate up to three timetable options from the selected catalogue. Nothing is applied until the student selects an option and confirms replacement. Tasks, assignments and personal events are retained. Changing the catalogue, selected modules or preferences invalidates earlier options.

Supported rules are allowed class days, earliest start/latest finish, maximum distinct class days, tutorial order and compact gaps. Days, hours, maximum days and tutorial order can each be required or flexible. The engine never silently relaxes required rules; flexible misses are listed on each result. Any unsupported or ambiguous AI request is shown before a required review confirmation. Manual rules are always available.

Tutorial order is within a module and within each teaching week containing both lecture and tutorial. Same-week means after every lecture that week, Monday–Sunday. Same-day requires a lecture on that day and a tutorial after its last lecture. Modules without identifiable lectures cannot satisfy a required tutorial-order check. This does not verify the order of course content.

The search respects explicit teaching weeks, rejects class overlaps, retains weekend sessions, and excludes entire indexes with missing/invalid times or special-date sessions rather than silently dropping classes. Unknown/empty teaching weeks are conservatively assumed to overlap all weeks for clash checking. It searches at most 12 modules, with a bounded beam and 150,000 candidate evaluations; results disclose truncation. It cannot prove optimality or impossibility after pruning. Exam clashes, availability, travel time and personal events are not checked.

## Existing AI connection and spending

`api/plan-preferences.js` uses the same server-side `OPENAI_API_KEY`, Supabase URL and publishable key as the photo reader. It verifies the Google-linked user through Supabase Auth and consumes the existing atomic `consume_ai_timetable_quota` before making exactly one OpenAI request. No database migration is needed. The existing photo reader is unchanged.

**The allowance is shared with photo imports.** The shared allowance includes five scans per Singapore calendar month across AI features, without a daily limit. Users can request extra scans in Settings and the owner must approve them. Deployed database configuration is authoritative. Failed AI attempts count once quota has been reserved, and the UI explains this. A separate, more generous text-planning allowance can be added later as an explicit database change.

- Model: `OPENAI_PLANNER_MODEL`, otherwise `OPENAI_TIMETABLE_MODEL`, otherwise `gpt-6-luna`. The photo-reader model is not changed.
- One request per interpretation, up to 1,000 input characters and 1,800 output tokens including reasoning; no automatic retries. Parsing uses structured output plus independent runtime validation.
- Only the entered request text is sent to OpenAI, with fixed instructions. The selected modules, complete catalogue, calendar items and account details are not sent. `store: false`; the API does not log prompts, credentials or provider error details. This does not promise zero provider retention.
- The raw request stays in the page's text box; it is not added to saved planner state. Confirmed preferences use the app's existing local/cloud state storage.
- Regenerating timetables and editing preferences run locally with no AI call.
- `AI_PLANNER_ENABLED=false` disables this endpoint while keeping manual planning and photo reading available.
- These per-account quotas are not a global dollar cap. Set the desired project hard spending limit and alerts in OpenAI's dashboard. Adding US$10 in credit does not change the app's quota. No credit purchase or billing setting was changed by this implementation.

## Review and verification

Run `node scripts/preview-planner.cjs` and visit `http://127.0.0.1:4174/`. This review server is isolated from cloud services and displays a clear banner. It uses sample module selections and sample semester dates; those dates are not an official NTU calendar. Manual controls and real-catalogue generation work. It deliberately does not simulate AI as if it were live.

Checks:

```text
node --test tests/planner-engine.test.cjs tests/planner-api.test.cjs
node tests/planner-browser.cjs
node tests/catalogue-browser.cjs
python -m unittest discover -s tests -v
```

Browser checks require Playwright in `NODE_PATH` and an installed browser (`BROWSER_EXECUTABLE` if needed). They block external requests and simulate AI/auth responses. They exercise review confirmation, real catalogue scheduling, stale responses, quota failure, escaped model notes, replacement with data preservation, keyboard use, and desktop/mobile layout. They do not establish live model interpretation quality.

## Deployment and live verification

Deploy through the repository's main branch and existing Vercel integration. The required server environment is the same as the photo reader; no database migration is needed for the shared allowance.

The server secrets are not available in the local workspace. Automated API/browser tests use simulated AI/auth responses. A live check still needs a Google-signed-in test account on a configured deployment: exercise a few requests, including ambiguous and unsupported requests, and confirm the shared quota and remaining-credit messages. This consumes the existing AI allowance. Passing the build and route checks does not establish live interpretation quality.

Service-worker assets are versioned at 45; API paths bypass its cache. The local preview disables service-worker registration so it does not leave a stale offline review behind.
