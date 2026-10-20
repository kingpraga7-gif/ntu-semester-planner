# NTU public module catalogue research

Checked: **20 October 2026, Asia/Singapore**. Repository baseline: `8e0605aa53bae01b7f1f60167617210d4ec32e81`.

## Follow-up: requested NTUMods.com import

The current [NTUMods module browser](https://ntumods.com/mods) exposes a complete linked code/title list. All **1,092 unique records** were captured and checked against its stated count. Source: AY 2026/27 Semester 2; SC1002 is not present. The cached source listing and its retrieval timestamp are committed so the import is reproducible.

Exact code comparison with the union of current full-time and part-time NTU WISH snapshots found 1,087 matches. NTUMods-only: BS2010, BS2110, BS3102, BS3332, CS4027. WISH-only: BS2030, BS3120, RE6005, RE6012, RE6016. Neither source is silently rewritten to agree with the other. The new NTUMods view retains all its records, while unmatched timetable/AU fields remain unknown. The original WISH views retain their complete data.

Matched index identifiers and sessions are deduplicated across study modes, yielding 4,307 indexes in this joined view. This is newer WISH-derived detail, not a claim to reproduce NTUMods' separately reported 4,306-index snapshot. No current schedules are borrowed from a historical offering.

The [documented bulk API](https://ntumods.com/developers) supplies module, index and exam exports, but requests here returned HTTP 403 (`1010`) and the browser download returned `ERR_BLOCKED_BY_CLIENT`. No controls were bypassed. Therefore descriptions, complete historical records, prerequisite graphs and NTUMods exam exports have **not** been imported. The current module list was obtained through readable public browser listings, without looping over individual module APIs. Source terms permit free read-only use and request caching, modest request rates, and clear accuracy warnings.

`scripts/import_ntumods.py` accepts the cached listing or a user-downloaded bulk module file. Validation rejects partial lists, duplicate codes and cross-semester joins. Regression tests verify unmatched records are retained without fabricated AUs/times and that browser selections and personal planner entries survive the new default catalogue.

## Official sources

- [NTU public Class Schedule](https://wish.wis.ntu.edu.sg/webexe/owa/aus_schedule.main): the live form defaults to `2026;2` and also offers `2026;1`. These denote AY 2026/27 Semesters 2 and 1. The form explicitly separates full-time (`F`) and part-time (`P`) searches.
- [NTU public Content of Courses](https://wis.ntu.edu.sg/webexe/owa/aus_subj_cont.main): the live form also defaults to 2026 Semester 2. A complete public Semester 2 search returned 1,103 course-code headers. All 1,089 full-time Semester 2 schedule codes were present and their AUs agreed exactly. Course descriptions were used for cross-checking, not copied into the app.
- [NTU Academic Calendars](https://www.ntu.edu.sg/admissions/matriculation/academic-calendars): term chronology distinguishes the Semester 1 currently in progress from the next published semester. A newly published future schedule is not a reason to replace an existing student's semester dates.

## What changed

The old file was retrieved on 27 August 2026 and contained 1,133 full-time Semester 1 modules. A fresh full-time Semester 1 search now returns 1,117:

- Added: `CM1001`.
- Removed from this public full-time listing: `E1102L`, `E2005L`, `E2101L`, `E2103L`, `E2104L`, `E2110L`, `E3011L`, `E3012L`, `E3013L`, `E3014L`, `E3015L`, `E3017L`, `E3018L`, `E3019L`, `E3101L`, `E3102L`, `MS4681`.
- Fifteen continuing module records changed in their published metadata/indexes/sessions.

Removal here means absence from that particular public term/mode search. It does not establish permanent withdrawal of a course. In particular, part-time offerings are separate: Semester 1 has 22 part-time course codes absent from the full-time list; Semester 2 has three.

| AY 2026/27 | Modules | Indexes | Sessions |
| --- | ---: | ---: | ---: |
| Semester 1 full-time | 1,117 | 4,521 | 8,869 |
| Semester 1 part-time | 68 | 85 | 137 |
| Semester 2 full-time | 1,089 | 4,258 | 9,585 |
| Semester 2 part-time | 40 | 54 | 158 |

The source contains a valid PH4511 module header and an empty class-index table in Semester 2. It is included with a notice rather than given invented sessions or silently removed.

## Scope and verification

Snapshots preserve published codes, titles, AUs, prerequisite text, remarks, index/group identifiers, exact days/times, venues and week rules. Each includes the requested academic year, semester, study mode, actual retrieval timestamp, source URL and SHA-256 of the source response.

All four searches produced the expected table structure with no parser warnings. Validation checks term headings, module uniqueness, minimum record counts, index/session structure and time validity. Unknown or unpublished class data is preserved as such. A source outage or invalid response prevents replacement during refresh; a browser load failure is labelled explicitly and keeps saved student data.

The course-content list and the schedule have different purposes. A content-only record is not evidence that a registerable index exists, so course-content-only entries are not turned into scheduled offerings. Likewise, these public sources do not establish vacancies, student eligibility, complete degree requirements or official exam dates. The existing programme-relevance heuristic has not been promoted to a verified curriculum rule.

## Keeping the catalogue current

Run `python scripts/refresh_public_catalogues.py --academic-year 2026` to rediscover and refresh every published regular semester for this AY. Do not guess a future term from the date or relabel an older file. Review the generated counts/notices and the data diff before publishing. For the next AY, pass that year's starting year after NTU publishes it; update the PWA asset list if new snapshot filenames are introduced.

The app shows the selected catalogue and retrieval date, defaults to the newest published full-time snapshot for a new catalogue preference, retains explicit student choices, and flags snapshots over 14 days old. It does not silently fetch unofficial third-party data or claim real-time registration information.
