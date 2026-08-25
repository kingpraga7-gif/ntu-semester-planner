# NTU Planner Privacy Notice and Consent — Pilot Draft

Version 1.0. This draft is for product testing and professional review. It is not a claim of NTU approval or legal compliance.

## Operator details required before launch

- Operator/legal entity: `[complete before launch]`
- Address: `[complete before launch]`
- Privacy/data-protection contact: `[complete before launch]`
- Contact email: `[complete before launch]`

This is an independent pilot unless NTU confirms otherwise in writing. Users must never enter an NTU password into it.

## Data handled

Cloud users may provide a unique username and private account/recovery email; preferred name; faculty, programme, intake, study year and pathway; self-entered AU history; classes, assignments, assessments, events, study blocks, tasks, locations and reminder settings; consent choices; and limited account/sync health metadata.

When a user starts the timetable-image reader, the images are sent to the configured AI service for that request. The app does not intentionally write the uploaded image to its planner database. The final notice must document the processor's handling and retention from the actual service agreement and configuration.

The pilot does not need an NTU password, NRIC, passport number, banking details, health data or precise live location.

## Purposes

Data is used to create and sync the user's planner, provide academic-planning and location features, process a timetable image when requested, secure/diagnose the service, and—only with a separate optional choice—produce de-identified product analytics. Data must not be sold or used for advertising, disciplinary monitoring, credit decisions or academic evaluation.

## Providers and transfers

The architecture may use Supabase for database/authentication, Vercel for hosting/functions and the configured OpenAI API service for image reading. External map/campus links open only when selected. Before launch, list the actual providers, processing regions, retention and safeguards for transfers outside Singapore.

## Admin boundary

The verified owner may see username/account label, programme metadata, consent version, account health, last activity and aggregate metrics. The current owner overview does not expose login emails, passwords or private planner contents.

Any future private-content support access must have a specific reason, appropriate user authorisation, least privilege, an expiry and an audit record. Bulk browsing of student schedules is prohibited.

## Consent and withdrawal

Cloud storage is optional; the planner can remain local without an account. Required cloud consent and optional analytics are separate choices.

Under **Settings → Privacy & consent**, a user can review the recorded choice. Withdrawing cloud consent removes that user's synced planner and operational profile rows, signs out and keeps the local copy on that device. The authentication account is not yet deleted by this control; an authorised account-deletion workflow and contact are required before launch.

## Retention proposal

The operator must approve exact periods before launch. Keep active planner/profile data only while needed for the account; do not intentionally store timetable images in the app database; retain audit/security events for a documented limited period; and configure provider logs/backups to the shortest practical period. The deletion procedure must cover live data, processors and backups where technically possible.

## Accuracy and official sources

Module suggestions, AU estimates and generated timetables are planning aids. Current official NTU systems, published rules and staff advice remain authoritative. The app must display source/retrieval dates and must not invent missing class, exam or curriculum data.

## User requests

Before public testing, provide a working route for users to request access, correction, export, consent withdrawal and deletion, plus a published privacy contact and response procedure.

## Consent record

Store only the user identifier, notice version, accepted/updated timestamps, required cloud/source-of-truth acknowledgements and optional analytics choice. A new purpose or disclosure requires a new notice and choice.

## Pre-launch checklist

- Complete operator and privacy-contact details.
- Obtain Singapore PDPA and, if partnering, NTU policy/contract review.
- Confirm provider regions, retention, security and cross-border safeguards.
- Implement authenticated account-deletion/access/correction requests.
- Define incident response and notifiable-breach assessment.
- Set/test retention and deletion for live data, backups and logs.
- Review every admin role and test Row Level Security.
- Obtain written permission for NTU branding, non-public data and affiliation claims.
- Run a security review before production admin tools or public sign-up.
