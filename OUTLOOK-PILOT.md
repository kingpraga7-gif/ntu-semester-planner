# Smart Inbox private pilot (release 50)

## What is implemented

- NTU student inbox, limited to the configured Google-linked planner owner. Up to 200 recent messages from the Inbox folder only, Graph GET with delegated User.Read and Mail.Read. No write, send, read receipt, attachment, refresh token or background service. A pop-up uses OAuth authorization code with PKCE, random state, same-origin/source validation, and a dedicated callback. Outlook tokens and message previews/analysis stay in tab memory; closing, refreshing, sign-out, changing planner account or disconnecting clears them. Microsoft consent itself may persist until revoked.
- Local category labels, search, manual recategorisation, interest preferences, on-demand daily briefing. Not an automatic scheduled digest. Illustrative sample inbox is available without real emails or tokens; sample items cannot be saved.
- Optional batch AI of at most eight explicitly selected non-confidential previews; common identifiers redacted on client and server; actual redacted previews shown for review. Shared existing atomic AI credit RPC, one credit per batch. No raw email data in Supabase; no OpenAI tools; no message actions; outputs validated and dates require evidence plus human review. AI provider monitoring retention may apply; auto-redaction cannot guarantee removal of all private content.
- Reviewed deadline/task or event import uses existing planner storage and sync. Only the reviewed title/date/time, generic category, and SHA-256 duplicate-prevention key are saved. Interests can be explicitly saved to planner profile. Not a bidirectional Outlook calendar sync.

## Prerequisites

The owner has **not** granted this app access to any actual Outlook mailbox yet. Enabling is gated off by default. Confirm NTU permits a third-party read-only student mailbox app and optional external AI processing of non-confidential mail. If blocked by Microsoft/NTU, ask [NTU CITS](https://www.ntu.edu.sg/life-at-ntu/internet-account-and-policy/contact-service-desk); do not bypass controls or request broad tenant-wide application permissions.

1. In [Microsoft Entra admin center](https://entra.microsoft.com/), register a new app in a tenant you administer. Choose accounts in any organisational directory if permitted (not consumer Microsoft accounts). If NTU must own the registration, request CITS help instead.
2. Under Authentication, add a **Single-page application (SPA)** redirect URI exactly `https://ntu-planner.vercel.app/outlook-callback.html`. Do not configure implicit grant or create a client secret. If a different production hostname is used, use that origin instead.
3. API permissions: Microsoft Graph **Delegated** `User.Read` and `Mail.Read`. No Application permissions, Mail.ReadWrite, Mail.Send or offline_access. Do not grant access to all users on behalf of NTU. Microsoft's standard authorization/consent flow must succeed for the student's own mailbox.
4. From Supabase Authentication > Users, copy the UUID of the existing Google-linked owner account. In Vercel production environment variables, set:
   - `OUTLOOK_CLIENT_ID`: Application (client) ID from Entra (public UUID, not a secret).
   - `OUTLOOK_TENANT_ID`: `organizations` (default; or exact approved tenant UUID).
   - `OUTLOOK_PILOT_USER_ID`: the owner's Supabase UUID.
   - `OUTLOOK_INBOX_ENABLED=true` once NTU permits read-only access.
   - `OUTLOOK_AI_ENABLED=true` only after confirming NTU permits sending selected non-confidential previews to the AI provider and updating privacy/retention notice as appropriate.
   - Optional `OPENAI_INBOX_MODEL` uses existing configured model if omitted.
   - Existing `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `OPENAI_API_KEY` and shared quota migration are reused. No database migration needed. Re-deploy after setting env variables.
5. Sign in to NTU Planner with Google, open Smart Inbox, tick read permission, choose Connect Outlook, then select school address ending @e.ntu.edu.sg. If approval required, stop and contact CITS. Verify correct account, messages, logout/clear, privacy and no changes to original Outlook. Check one eligible redacted preview and AI consent only with permission.

## Unverified until credentials and policy available

Live Microsoft OAuth and tenant consent, correct SPA registration, Graph response in NTU tenant and live OpenAI classification have not been tested. The release is a gated pilot, not approval to process any student's emails. Test only with synthetic messages until permission is obtained. Before widening to other students, review NTU rules, PDPA, privacy notice, security audit and cross-border data processing. Phase 5 (chat assistant, replies) is not included.

References: [Microsoft auth code & PKCE](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow), [Graph permissions](https://learn.microsoft.com/en-us/graph/permissions-reference), [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data).
