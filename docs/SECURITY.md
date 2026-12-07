# Security implementation and verification

Updated 2 November 2026. This is an implementation review and regression-test record, not a certification or a complete penetration test.

## Fixes from the API review

### Session revocation

Logout now atomically increments the account's session version before clearing the cookie. All existing sessions for that account are signed out, including copies of the cookie. A replayed old logout cannot revoke a newer session because the version must still match. Accounts created before the version field existed are covered. Password changes, recovery and sensitive access changes also revoke old sessions. JWTs retain their eight-hour expiry and algorithm restriction.

### Admin actions

Every state-changing `/api/admin/*` operation requires password confirmation within the previous 10 minutes, in addition to the Admin role. The interface opens a confirmation dialog when needed; cancellation leaves the action unapplied. The server returns HTTP 428 until confirmation succeeds through `POST /api/auth/reauthenticate`.

The confirmation timestamp is signed into the session token. Expired or future timestamps are rejected. Reconfirmation does not grant a role. The default demo Admin password is rejected for production login/confirmation; change it before deployment using local account password change or a controlled administrative process. No normal account passwords were automatically changed by this update.

Security events record login success/failure, password-reset/change, Admin confirmation success/failure, and attempted Admin mutations. Mutation attempts are written before handlers run; completion updates the HTTP status/outcome. Admins can inspect the latest 100 events under Administration → Security. Events expire after 90 days. They do not include request bodies, passwords, session cookies, email-link tokens, or arbitrary headers. They reference the account ID when known. Database admins can alter these events; this is not an immutable external audit service.

### Abuse limits

| Scope | Limit | Enforcement |
| --- | --- | --- |
| All API requests | 600 per minute per IP | In-process IP limiter, before JSON parsing |
| Authentication POSTs | 60 per 15 minutes per IP | In-process IP limiter |
| Login | 15 per 15 minutes per normalised email | Atomic MongoDB counter, shared across processes |
| Recovery requests | 5 per 15 minutes per normalised email | Atomic MongoDB counter |
| Verification resend | 5 per 15 minutes per normalised email | Atomic MongoDB counter |
| Outgoing account links | 1 per minute per account and link purpose | Atomic MongoDB counter; duplicate requests return generic responses |
| Reset attempts | 10 per 15 minutes per supplied token | Atomic MongoDB counter, plus the IP limit |
| Password change / Admin confirmation | 5 per 15 minutes per account, separately | Atomic MongoDB counter |
| Resource API | 180 per minute per account | Atomic MongoDB counter |
| Ratings and feedback combined | 20 per minute per account | Atomic MongoDB counter |
| Upload/resubmit attempts combined | 20 per 15 minutes per account | Atomic MongoDB counter |
| Admin API | 120 per minute per account | Atomic MongoDB counter |

Limits use fixed time windows and include successful requests. A fixed window can allow requests near both sides of a boundary. Rejections return HTTP 429 and a `Retry-After` value. Expiry indexes clean up counters, while enforcement independently uses window identifiers. Limits are not CAPTCHA, MFA, a distributed firewall, or a guarantee against denial of service. The local IP stores reset on process restart; MongoDB account counters persist until expiry. Recovery responses remain generic when delivery fails and details are logged server-side.

Do not set Express proxy trust broadly. `TRUST_PROXY_HOPS=0` is the local default. Set the exact hop count only behind a known proxy chain that prevents direct untrusted access. Incorrect proxy configuration can group real users under one IP or allow spoofed source addresses.

### Peer feedback

Repeated identical ratings/feedback are atomic no-ops. A unique notification key suppresses multiple notifications from the same actor for the same resource/action in each 15-minute window, including value toggling. Genuine values still update. Replaying identical feedback after an Admin resolves a report does not reopen it; a changed reason/classification is required. Counters limit attempts even when the content is unchanged.

### Upload memory and storage

- Maximum file size remains 25 MiB. File type/content checks and private file delivery remain in place.
- Up to four uploads can be active per server process. A MongoDB lease permits one active upload per account across processes. Leases refresh while the request is active and expire after two minutes without refresh after a crash.
- Each account can retain at most 250 MiB and 100 resources, counting pending, rejected, approved and archived resources. Administrators must remove unused resources to reclaim quota; archive alone does not reclaim it.
- Quota is checked before multipart parsing and again against the actual file size before persistence. A replacement excludes its old resource from the calculation. The account lease prevents simultaneous submissions from racing the quota check.
- A response/disconnection releases the upload slot. Successful handlers explicitly release the lease before returning. Failed requests do not intentionally retain a lease, and owner matching prevents deleting another process's lease.
- Resource listing aggregations have a five-second MongoDB execution budget. This bounds that database operation, not the entire HTTP request or every database query.

Four in-memory 25 MiB files still consume substantial memory plus parsing overhead. The concurrency cap is per process: a deployment with multiple workers must size total memory accordingly and add proxy request limits/timeouts. Streaming to private temporary storage, global disk-capacity monitoring and malware scanning remain further protections.

## Test evidence

`server/test/security.test.js` uses an isolated real MongoDB process and temporary files/mail previews. It checks copied-cookie replay, stale logout, legacy session versions, correct/incorrect/expired/future Admin confirmation, uppercase-ID self-demotion protection, security-event permissions, parallel notification deduplication, report resolution preservation, atomic counters, account-based login throttling, recovery cooldown, byte/file quotas, replacement quota accounting, cross-process account leases, process concurrency release, and production rejection of the default Admin password.

The original integration/browser suites also run with the protections enabled. The browser suite exercises the actual Admin password dialog before a mutation. See `CHECKS.md` for the latest executed outcomes.

## Remaining security acceptance work

This update does not implement MFA. Password re-confirmation reduces the power of an unconfirmed stolen session; theft of a recently confirmed session still permits Admin actions during its confirmation window. Admin MFA and an external security audit remain appropriate before public use.

HTTPS certificates, proxy trust, SMTP transport/provider policy, host/database access controls, secret rotation, backups/restoration, malware scanning, security alerting, cross-browser CSRF/XSS evaluation and production load resistance depend on further implementation or testing. SameSite cookies and Origin checks exist, but a complete CSRF assessment has not been performed. Normal logout intentionally signs out all devices. Domain restrictions and email-verification policy remain operator settings rather than automatically guessed university rules.

Passing tests establish these particular behaviors, not the absence of vulnerabilities.
