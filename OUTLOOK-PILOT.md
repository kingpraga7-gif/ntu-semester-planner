# Smart Inbox private subject-only pilot (release 51)

- Owner-only, Microsoft Graph delegated User.Read and Mail.ReadBasic. Mail.ReadBasic denies email bodies, previews, attachments and extended properties; no send, write or background sync. The Inbox query retrieves only subject, ID, received date, read status and a link to Outlook. No sender/recipient fields. Tokens and subjects remain in tab memory. A token with broader mail permissions is rejected.
- Free local categorisation uses the subject only; ambiguous titles go to Unsure / needs your review. Optional AI only receives explicitly selected, redacted subject lines (1–8 per batch) plus temporary indices, no other email fields or interests. Server rejects extra fields and requires explicit consent, owner identity and quota. Output is category only, no summaries or inferred dates. Manual review and planner import remain available; only user-reviewed planner items are saved.
- Sample inbox uses synthetic subject lines and local sorting; no actual mail or AI calls.

## Setup and safety gates

1. Confirm NTU permits third-party read-only basic mail access; separately confirm external AI processing of selected non-confidential subjects. Subject lines can contain sensitive information. No permission bypass: request CITS assistance if Microsoft requires approval.
2. Entra application: multitenant organisational accounts, SPA redirect https://ntu-planner.vercel.app/outlook-callback.html. Configure **delegated User.Read and Mail.ReadBasic ONLY**; remove Mail.Read and any broader scopes. Do not grant tenant-wide consent. No client secret or offline access.
3. In Vercel production set OUTLOOK_CLIENT_ID, OUTLOOK_TENANT_ID=organizations and OUTLOOK_PILOT_USER_ID (verified Google-linked owner). Keep OUTLOOK_INBOX_ENABLED=false until permitted read-only access is confirmed. Keep OUTLOOK_AI_ENABLED=false until permission for external subject classification is confirmed. Redeploy after changes. Existing Supabase and shared AI quota are reused; no migration needed.
4. Sign in to Planner with Google, open Smart Inbox, confirm basic read permission and connect your school account. Stop if approval is required. Verify subject only, no body, no changes to Outlook. Test AI only after permission, with non-confidential subjects; optional OpenAI standard monitoring retention may apply and redaction is imperfect.

References: [Graph permission reference](https://learn.microsoft.com/en-us/graph/permissions-reference#mailreadbasic), [NTU CITS](https://www.ntu.edu.sg/life-at-ntu/internet-account-and-policy/contact-service-desk).
