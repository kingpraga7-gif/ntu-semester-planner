# NTU Semester Planner MVP

A dependency-free, responsive Progressive Web App for classes, assignments, personal events, study blocks, reminders and campus navigation.

## Module catalogue refresh — 20 October 2026

Explore modules now reads `data/catalogues.json` instead of a hard-coded August Semester 1 snapshot. NTU's public form currently publishes AY 2026/27 Semesters 1 and 2. Both semesters and both study modes are included. The requested **NTUMods Semester 2 (all)** view now opens by default unless the student has chosen another catalogue.

### NTUMods.com import

The complete current [NTUMods public module browser](https://ntumods.com/mods) list has been imported: **1,092 unique codes and titles** for AY 2026/27 Semester 2. It is stored in `data/ntumods-2026-s2-list.json`, with retrieval time and source attribution. The combined view joins 1,087 matching codes to the same-term full-time/part-time NTU WISH records, exposing 4,307 matched indexes with mode labels. The four original NTU-only catalogues are retained.

Five NTUMods codes have no exact current WISH match: BS2010, BS2110, BS3102, BS3332 and CS4027. They remain searchable with an explicit notice, unknown AU and no invented timetable. Conversely, BS2030, BS3120, RE6005, RE6012 and RE6016 remain available in the original NTU catalogues even though they are absent from NTUMods' current list. SC1002 is absent from both sources.

This is a current-list import, **not a copy of every historical record, description or exam on NTUMods**. Its documented bulk JSON export returned HTTP 403 and the browser download was blocked. The importer did not bypass these restrictions or crawl module APIs in a loop. Public module-browser listings were used for the complete current code/title list; NTU WISH supplied matched timetable details. The site's reported 4,306 indexes are not claimed to match the newer WISH-derived 4,307 indexes.

To rebuild this view after refreshing the NTU snapshots:

```powershell
python scripts/import_ntumods.py --listing data/ntumods-2026-s2-list.json --academic-year 2026 --semester 2 --expected-count 1092
```

The importer also accepts a locally downloaded [NTUMods bulk module export](https://ntumods.com/data/api/modules.json), filters its historical records to the requested term, validates the published record count and keeps unsupported schedules unconfirmed. Refresh the cached listing and its retrieval timestamp when obtaining new source data. The [NTUMods developer terms](https://ntumods.com/developers) describe the free read-only data, caching guidance and absence of guarantees. NTUMods is an independent source; STARS remains authoritative for registration.

| Catalogue | Modules | Indexes | Class sessions |
| --- | ---: | ---: | ---: |
| Semester 1, full-time | 1,117 | 4,521 | 8,869 |
| Semester 1, part-time | 68 | 85 | 137 |
| Semester 2, full-time | 1,089 | 4,258 | 9,585 |
| Semester 2, part-time | 40 | 54 | 158 |

These are separate offering lists, not counts of unique modules across the university. Students can switch catalogues in Explore modules or Plan semester. Search and Show more expose all records in the selected catalogue. Each snapshot displays its actual retrieval date in Singapore time and warns after 14 days. This remains a published snapshot, not a live vacancy feed.

Existing Semester 1 module selections migrate into their own selection bucket. New selections are isolated by semester and study mode; existing classes, tasks and assignments are preserved. Generated plans cannot be applied against semester dates from another term. PH4511 is retained in Semester 2 with an explicit notice because NTU has not published its class indexes.

See [the source research and comparison](MODULE-CATALOGUE-RESEARCH.md) for the scope, checks and changes from the previous data.

### Refresh all published terms

Install the importer dependency, then run:

```powershell
python -m pip install -r scripts/requirements.txt
python scripts/refresh_public_catalogues.py --academic-year 2026
python -m unittest discover -s tests -v
```

The refresh discovers regular semesters from NTU's public form, fetches both full-time and part-time schedules, validates every response, and replaces the manifest last. It refuses unpublished/wrong terms, malformed schedule structures, invalid times and unexpectedly small results. Source hashes and retrieval timestamps are saved. It does not access private NTU systems or touch planner/user data.

To refresh only one snapshot, use `scripts/scrape_public_wish.py --academic-year 2026 --semester 2 --study-mode full-time`; output filenames now follow the requested term rather than always overwriting Semester 1. The full refresh is preferred because it also updates the manifest.

Browser regression checks are in `tests/catalogue-browser.cjs`. With Playwright installed, run `node tests/catalogue-browser.cjs`; `BROWSER_EXECUTABLE` can point to an installed Chromium browser and `TEST_OUTPUT` can select a screenshot directory. The checks use an isolated local server and block external services, so they never sign into real accounts or change cloud data.

## Release 33 public premium reader and owner credits

Every signed-in account can use the premium registration-table reader without a shared access code. The server validates the user's Supabase session and provides five included AI scans per Singapore calendar month, shared across AI features with no daily limit. Users may request extra scans in Settings; the owner reviews and approves or declines requests from Admin. Approved credits are consumed after included scans and remain available until used. Apply supabase-ai-credit-requests-migration.sql after the existing schema. Anonymous users keep the free on-device reader.

Run `supabase-public-ai-reader-migration.sql` once before deploying this release. The migration creates only private quota counters and a signed-in RPC; it does not alter planner entries. Keep the OpenAI API key only in Vercel and keep an OpenAI project budget or spend alert enabled.

Timetable photos are sent to OpenAI only after the user selects them and presses **Read registration table**. The planner does not store the source photos in Supabase.

## Release 31 local cloud and account migration fix

The local preview now falls back to this project's browser-safe Supabase publishable configuration when the Vercel-only `/api/sync-config` route is unavailable. The deployed app continues to read its configuration from Vercel. Existing planner data remains in local storage and receives a new pre-update backup before migration.

People who used the planner without creating an email password should choose **Continue with Google** rather than entering a guessed password. If they previously used a Supabase email link or one-time code, they should choose the Google account with that same email. Supabase can automatically link the verified identities. If the planner was used only on that browser, the current device copy is uploaded after Google sign-in; if both cloud and device copies exist, the app asks which one to keep.

Local Google testing still requires `http://127.0.0.1:4173/**` in the Supabase redirect allow list. The Google provider, OAuth client and `supabase-google-auth-migration.sql` must be configured once as described below.

## Release 30 local Google-login pilot

This release makes **Continue with Google** the primary cloud-login path. Google handles identity and forgotten-password recovery, so the planner does not need Resend or a purchased sender domain for Google users. Existing email/password accounts remain available and no local or synced planner data is removed. New Google accounts receive a unique internal username automatically.

Before testing a new Google account, run `supabase-google-auth-migration.sql` once and enable the Google provider in Supabase using a Google OAuth web client. The local app is ready for this configuration but the provider must be enabled in the project dashboard.


## Release 29 local public-account and day-navigation pilot

This branch adds an NTUMods-style academic layer without removing the existing planner:

- student profile, degree-AU estimate and completed-semester history;
- a searchable catalogue of 1,125 public NTU modules for AY 2026/27 Semester 1;
- module details with published indexes, class types, days, exact times, venues and teaching-week remarks;
- relevant/all/semester module views with click-to-add selection that works one module at a time on phones and desktops;
- a scalable, clash-pruned semester planner with no six-module cap that ranks options by preferred hours, free day and compactness;
- an exam and assessment timeline that keeps official, personal and assignment items visually distinct;
- an owner-only admin overview for consent, account health, source freshness and audit events;
- a friendly five-step first-use setup for profile, degree AUs and timetable preferences;
- migration-safe local storage with a pre-update backup that keeps existing anonymous users’ planner data;
- consent-before-cloud-sign-up with optional analytics separated from required cloud-storage consent;
- a focused class schedule that opens on today, filters out classes that do not run on the selected teaching date, and moves one day at a time;
- direct day navigation between the class schedule and the calendar day overview;
- unique usernames, email/password sign-in, confirmation links and email password recovery; and
- source-aware AU suggestions for exact programme, intake and pathway matches, with a permanent student override and a link to the official source.

The pilot runs only on the local `local-academic-platform-pilot` branch. It has not been deployed to the live Vercel project and the expanded Supabase schema has not been applied to the production database.

### Refresh the public module catalogue

`scripts/scrape_public_wish.py` reads the public NTU WISH class schedule without signing in. It never automates STARS, Degree Audit or another private student system. The importer validates the result and refuses to replace the catalogue if fewer than 100 modules are found.

```powershell
python scripts/scrape_public_wish.py --academic-year 2026 --semester 1
```

The generated snapshot is `data/modules-2026-s1.json` and includes source provenance, retrieval time, module count and validation warnings. Public pages and their permitted use should be reviewed with NTU before a commercial or officially affiliated launch.

### Academic and admin limitations

- Programme relevance is currently a code-prefix heuristic. Official curriculum-by-intake, prerequisite eligibility and degree-category rules require structured data or an NTU partnership.
- The public WISH snapshot does not provide a complete personalised degree audit or a complete official exam feed. Students must verify plans in official NTU systems.
- The planner is deterministic rather than generative AI: it compares published indexes, rejects overlaps and ranks valid choices. An AI explanation layer can be added later without letting AI invent class times.
- Reddit reviews are not copied into this release. A future review feature needs source permission, attribution, moderation, freshness controls and protection against treating anonymous opinions as facts.
- Location-video routes are not included until the team supplies and approves the videos, consent releases and storage policy.
- Only a database account explicitly assigned the `owner` role can see the Admin page. The owner does not receive passwords and is not granted access to `planner_state.data`. Any future support access to private content requires a separate, user-authorised and fully audited workflow.

The database additions in `supabase-schema.sql` create operational profile metadata, explicit admin roles and an audit log while preserving per-user Row Level Security for private planner data. The app owner must be added to `app_admins` through a trusted server-side/admin process; self-promotion is deliberately impossible.

The in-app notice is a product draft, not legal approval. Review `PRIVACY-CONSENT-DRAFT.md`, appoint a privacy contact, settle retention/deletion procedures and obtain professional/NTU review before inviting the public.

## Import a timetable photo

Open **Class schedule** and choose **Import registration table**. On a phone, the image picker opens the photo gallery; on desktop, it opens the file browser. Photos can be added one at a time or selected together, up to three, and removed before scanning.

The preferred input is the NTU registration table with `Course`, `Title`, `Class Type`, `Group`, `Day`, `Time`, `Venue`, and `Remark` columns. Upload consecutive screenshots in top-to-bottom order. The reader carries blank Course/Title cells down to continuation rows, including across photo boundaries. It counts every row containing Class Type, Day, and Time, then checks that count against the structured result.

When securely deployed, the AI reader sends up to three high-detail prepared images together to GPT-5.6 Luna using original image detail. It reads each row's exact venue and the teaching-week rule from that row's Remark cell. Rows with no printed week rule are treated as every teaching week. Low-confidence or mismatched-count results remain editable in the review list and are never imported automatically.

The original browser OCR remains as a free fallback when the secure server is unavailable or when `index.html` is opened directly from disk.

Always check the editable review screen before importing because image quality can vary. Selecting **Replace classes only** deletes the previous recurring classes and adds the reviewed ones. Assignments, study blocks, and personal events are preserved.

Imported week rules such as `Wk2-6,8-12` are stored with each class. Before replacement, the app asks for the Monday of Teaching Week 1 and uses it to map those week numbers to calendar dates. Recess dates are excluded without advancing the teaching-week number.

Under **Settings → Erase data**, class timetable data, personal events/study blocks, and assignments/deadlines each have their own separate erase action.

## Calendar controls

The **Class schedule** opens on today and shows only classes that actually occur on the chosen date, so teaching-week rules and recess are respected. Use the day arrows or the seven-day strip, then choose **Open day in calendar** to jump straight to the agenda for that date. In the calendar agenda, the previous/next controls move one date at a time without closing the view. Tapping a calendar date remains read-only until **Edit day** is selected; tapping a course itself still opens that recurring course for editing. Dates use the device local timezone so the selected day does not shift on phones in Singapore.

## Campus locations

The **Campus locations** screen provides an offline-searchable directory of common North Spine, South Spine, The Hive, The Arc, NBS and SCSE teaching venues. Timetable venue strings are matched automatically, including bracketed registration-table forms such as `LT19 [LT19 (N2)]`, `LHN-TR+27`, `LHS-TR+38`, `ABS LT6`, `S4-CL4` and `TR+108`.

Selecting **Find room** opens a phone-friendly guide containing a room-specific NTU record with only the selected venue's official code, level or basement, building and capacity, plus a live image search and free Google Maps directions. It does not send the student to the full facilities directory. The image search is linked rather than copied into the app because third-party images can be outdated or copyrighted. `HWLAB2` is deliberately marked **Needs verification** because only its general SCSE building and level could be corroborated; campus signs remain the authority.

The directory itself requires no paid API and works offline after the PWA assets have been cached. Map directions, live photos and official-source links require an internet connection.

## Secure AI reader setup

### AI semester planning

A natural-language preference box is available in **Plan your semester**. It reuses the existing server key and shared photo-reader allowance; timetable calculation itself runs locally. Users review editable required/flexible preferences before comparing up to three actual class-index combinations. See [AI-PLANNER-REVIEW.md](AI-PLANNER-REVIEW.md) for supported rules, limitations, configuration, tests and live verification. Run `node scripts/preview-planner.cjs` for an isolated manual preview at `http://127.0.0.1:4174/`.

The AI endpoint is implemented in `api/read-timetable.js`. The OpenAI API key is read only from the server environment and is never placed in the browser files.

1. Deploy this folder as a Vercel project.
2. In the Vercel project settings, add `OPENAI_API_KEY` using the API key from the paid OpenAI Platform account.
3. Optionally leave `OPENAI_TIMETABLE_MODEL` unset; it defaults to `gpt-5.6-luna`.
4. Run `supabase-public-ai-reader-migration.sql`, then deploy. Signed-in accounts receive premium access automatically.

Do not commit a `.env` file, paste the OpenAI API key into `app.js`, or enter the OpenAI key in the planner UI. Set a low monthly project budget or spend alert in the OpenAI Platform as an additional safeguard.

## Run it

Opening `index.html` works for most features. PWA installation and notification support require a local web server. From this folder run:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Cloud sync setup

The planner keeps a local copy for fast loading and securely syncs the full planner between a laptop and phone through Supabase. Google is the recommended login because Google handles password recovery without planner-sent email. Existing Supabase email/password accounts continue to work. Timetable source photos are not synced.

1. Create a Supabase project and open its SQL editor.
2. For a fresh project, run `supabase-schema.sql`. For a project that already has Release 29, run only `supabase-google-auth-migration.sql`. Both paths preserve existing users, anonymous browser data and synced planner rows.
3. In Google Cloud, create or select a project. Open **Google Auth Platform**, configure the app audience, and keep data access to the basic `openid`, `email` and `profile` scopes.
4. Create an **OAuth client → Web application**. Add the deployed Vercel address and `http://127.0.0.1:4173` as authorised JavaScript origins. Copy the Supabase callback URL shown under **Authentication → Providers → Google** into Google’s authorised redirect URIs.
5. In Supabase **Authentication → Providers → Google**, enable Google and save the Google Client ID and Client Secret.
6. In Supabase **Authentication → URL Configuration**, keep the deployed Vercel URL as the Site URL. Add both the deployed URL and `http://127.0.0.1:4173/**` to the redirect allow list while testing locally.
7. In Vercel project settings, keep `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the Supabase project API settings. An older `SUPABASE_ANON_KEY` also works.
8. Google login does not require Resend, custom SMTP or a purchased domain. Those are needed only if public users continue creating email/password accounts or requesting email password-reset links.
9. After redeployment, choose **Continue with Google** on each device and select the same Google account. When asked which planner to use, choose the cloud planner on the second device.

The browser still stores a local copy and JSON export/import remains available as a separate backup. If a device and the cloud contain different planner data at sign-in, the app asks which copy to keep and saves an internal pre-merge backup before downloading the cloud copy. Google users recover access through Google; legacy email password-reset requests remain generic so the screen does not reveal whether an email address has an account.

## Daily to-do checklist

The **To-do list** screen provides a quick task-and-date form, Open/Today/Completed/All filters and a clear-completed action. Checking a task gives it a short completion animation and draws a line across the title. Tasks also appear in Today, the monthly calendar and the read-only day overview. They are stored with the rest of the planner state, so signed-in users receive the same checklist on their laptop and phone.

The calendar uses a consistent colour key on desktop and phone: green for classes, coral for assignments, gold for study blocks, purple for personal events and blue for to-do tasks.

For dated items such as assignments, to-do tasks, study blocks and personal events, the editor calculates the weekday automatically from the selected date and no longer asks for a separate day. The main Add item button also follows the current section, so adding from Assignments reliably creates an assignment and returns it to the Assignments list.

## NTU Omnibus limitation

No undocumented Omnibus deep link is invented here. The navigation button uses Google Maps directions with the class location as its destination. If NTU publishes a supported Omnibus URL scheme or universal-link format, configure it in `getNavigationUrl()` in `app.js`; the app is prepared to prefer that URL and retain the map fallback.



### Semester lifecycle and results (release 46)

The active semester advances after its configured end date. The AY2026/27 Semester 2 dates are Week 1 Monday 11 January 2027, recess 1–5 March, last teaching Friday 16 April. Later generated dates are provisional and can be edited in Settings; use the published NTU academic calendar to verify them. Classes from expired terms are archived in `academic.timetableHistory`, while dated tasks and assessments stay intact. If an old import accidentally used the expired semester's dates, Settings offers an explicit copy of the archived timetable when the active timetable is empty. Imports with a new Week 1 date update the complete date range.

Degree progress → Import results screenshot supports one semester per batch (1–3 screenshots), on-device OCR and the optional existing authenticated, quota-limited AI reader. Crop identifiers. Review the selected semester, all codes, AUs and grades before saving; add missed rows manually. Reviewed modules replace an existing results record for the same semester. If you recorded AU totals previously, choose the matching legacy record to replace. Letter grades use weighted NTU 5-point GPA; pass/fail and other non-letter entries are excluded from GPA, while earned AUs count confirmed passes. CGPA is marked partial when AU-only records remain. Official NTU results remain authoritative.

Tests: `node --test tests/*test.cjs`. Browser integration: `node tests/academic-records-browser.cjs` (requires Playwright Chromium; optionally set BROWSER_EXECUTABLE). The screenshot reader API shares the existing AI quota and environment variables; no database migration is necessary.


### Registered AU reconciliation (release 47)

Degree Progress → Registered modules & AUs shows each distinct scheduled module, its AU value and the source. Missing catalogue entries remain visible as unknown rather than silently disappearing. Confirm individual modules (including manually registered modules without class sessions) using the course code and AU. Alternatively, enter the official registration total (for example, 22 AU) to display the correct semester load immediately; the module breakdown and difference remain visible. Both manual records and the confirmed total are scoped to the active semester. The premium registration screenshot reader now extracts printed course AU values and the review screen permits correction; the local reader allows manual AU entry. No database migration is required.


### Double-degree results (release 48)

Select Double degree in Degree Progress → Academic Profile. Business and Computing receives separate default names; any other double-degree combination can set both degree names. In semester results, allocate each course to Degree 1, Degree 2, both degrees, neither CGPA, or leave it unassigned until confirmed. Existing results are preserved, but old unassigned letter grades are excluded from both degree averages and the calculations are marked partial until reviewed. Each degree's GPA/CGPA is weighted by that degree's graded AUs; a shared course contributes to both calculations but its earned AUs are counted once in overall degree progress. Second majors and minors remain single-degree GPA views.

For separate degree reports from the same semester, select the report's degree and read each screenshot batch into the existing semester review. Matching courses merge, with shared memberships combined; mismatched grades/AUs are flagged without replacing existing results. The optional official figures section accepts the semester GPA and cumulative GPA printed on each degree report (the AI reader proposes unambiguous printed values when a degree-specific report is selected). These are labelled as reported; calculated values remain visible, and an older reported CGPA is not presented as current after a later term is recorded. Verify allocation against the official NTU audit; the app does not infer degree membership from course prefixes.

Automated tests: `node --test tests/*test.cjs`. No database schema change required.

## Release 49 — December 28 catalogue and planner refresh

The four NTU WISH snapshots were refreshed and validated on 2026-12-28. Semester 2 includes 1,139 full-time and 61 part-time modules; Semester 1 includes 1,117 and 68. SC1002 AI Foundation (2 AU, 41 indexes) is now published. NTUMods October snapshot remains available as historical reference; old saved selections are copied to the current full-time catalogue on the first migration, without deleting prior selections. The private degree record supplement is shown in Explore, including missing modules, but never invents public indexes or shares grades.

The planner uses the configured OpenAI model with medium reasoning and 5,000 output tokens (override reasoning with OPENAI_PLANNER_REASONING); it keeps the existing account quota. Optional refinement sends the current editable rules as context. Day-specific blocks, lunch windows, minimum buffers, and a ranking priority are enforced locally. Real class indexes and teaching-week clashes remain mandatory; walking routes, exams, seat availability, and personal events are not verified. The search is bounded and compares distinct schedules.

The official facilities snapshot is generated by `python scripts/refresh_venues.py`; it contains 232 facility rows. Additional unmatched public and personal timetable venue labels stay searchable with unverified exact locations. Official campus map and building-level directions are linked.
