# ExamPrep: Android Studio development handoff

Prepared 2 November 2026 from the current backend source. This is a native Android development specification, API contract and integration starter. An Android app/Gradle project has not yet been created or compiled. Existing verification covers the web/backend, not an Android build.

## 1. What you are building

Build **ExamPrep Android**, a native client for the existing study-resource system. Keep the existing Express API, MongoDB database, private file storage and security rules. Android must call the API; it must never connect directly to MongoDB or contain server secrets.

```mermaid
flowchart LR
  Android[Kotlin / Jetpack Compose] -->|HTTPS JSON and multipart; session cookie| API[Existing Express API]
  Web[Existing React web app] --> API
  API --> DB[(MongoDB)]
  API --> Files[Private uploaded files]
  API --> Mail[SMTP or local email previews]
```

The web client remains useful for comparison and faculty administration. An Android release expands the original web-only project scope; update your final report to describe that change.

### Existing repository

Workspace: `C:\Users\irfan\OneDrive\Desktop\SCD_Project`

| Location | Purpose |
| --- | --- |
| `server/src/app.js` | App configuration, registration/login/logout, API mounts |
| `server/src/auth.js` | Cookie sessions, permissions and Admin confirmation checks |
| `server/src/accounts.js` | Profile, recovery/verification, password changes, notifications |
| `server/src/resources.js` | Discovery, uploads, resubmission, files, ratings and feedback |
| `server/src/admin.js` | Moderation, taxonomy, access controls, analytics, security events |
| `server/src/models.js` | Database schemas and public user shape |
| `server/src/security.js`, `upload-security.js` | Request limits, notification suppression, upload quotas/leases |
| `client/src/pages/` | Existing screen behavior to reproduce in native UI |
| `docs/android-openapi.json` | Machine-readable API contract; all current explicit API routes |
| `docs/android-starter/` | Integration snippets to copy into a newly created Android project |
| `docs/SECURITY.md`, `OPERATIONS.md` | Existing security and hosting configuration |

## 2. Android project choices

Suggested starting choices, not existing project settings:

- Project name: `ExamPrepAndroid`; namespace/application ID: `com.examprep.android` (change before publication if your organisation requires another ID).
- New Project → **Empty Activity**, Kotlin, Jetpack Compose, Material 3, Kotlin DSL.
- Minimum SDK: **26**, as a project choice simplifying date/time handling. Select a compile/target SDK supported by your installed stable Android Studio; confirm current store requirements before release.
- Keep the Gradle wrapper, Android Gradle Plugin, Kotlin and Compose configuration produced by the project template compatible. Do not mix plugin versions from unrelated tutorials.
- Architecture: screen → ViewModel → repository → shared HTTP client/API. Use coroutines, StateFlow and lifecycle-aware collection. Keep network calls out of composable rendering functions.
- Libraries: Retrofit, an appropriate JSON converter (the starter uses Gson), OkHttp CookieJar, lifecycle ViewModel/runtime Compose, Navigation Compose, and coroutines. Use a version catalog and pin compatible stable versions from the maintainers. The Android plugin/JDK/SDK/dependency versions must be resolved and verified in the actual Android project; this handoff does not claim a tested Gradle dependency set.
- Start with manual dependency injection through one application container. A DI framework and Room are optional additions, not prerequisites for API integration.

Suggested package structure:

```text
com.examprep.android/
  ExamPrepApplication.kt
  data/
    remote/ExamPrepApi.kt, SessionCookieJar.kt, ApiClient.kt
    repository/AuthRepository.kt, ResourceRepository.kt, AdminRepository.kt
    model/              # API DTOs; keep separate from UI models
  ui/
    navigation/
    auth/               # login, registration, verification, recovery
    library/            # discovery and filters
    resource/           # detail, preview, rating, reporting
    upload/             # picker, metadata, progress, resubmission
    account/            # profile, password, notifications, ratings
    admin/              # moderation, people, taxonomy, analytics, events
    components/         # loading/errors, confirmation dialog, pagination
    theme/
```

## 3. Start the backend and connect a device

From the existing project root:

```powershell
# Existing installation, API only (keep this terminal open):
npm run dev --prefix server

# Optional: web and API together instead:
# npm run dev
```

For a fresh backend checkout, follow README: install root/server/client dependencies, run setup, start MongoDB, seed demo data, then start the API. Do not run setup/seed just to fix a networking issue; investigate the health endpoint first. Check `server/.env` privately; do not copy its contents into the Android project.

| Environment | Retrofit base URL (trailing slash required) |
| --- | --- |
| Android Studio standard emulator | `http://10.0.2.2:5000/api/` |
| USB device using `adb reverse tcp:5000 tcp:5000` | `http://127.0.0.1:5000/api/` |
| Physical phone on same trusted Wi-Fi | `http://<PC-LAN-IP>:5000/api/` |
| Release | `https://<your-deployed-host>/api/` |

`localhost` on the emulator refers to the emulator, not your PC. `10.0.2.2` is the emulator's host-loopback alias. With USB reverse, `127.0.0.1` on that device forwards to the PC. Use one hostname consistently: switching between these URLs does not automatically transfer cookies.

For a physical phone over Wi-Fi, confirm the API listens on a reachable interface, the PC and phone can communicate, and Windows Firewall permits only the necessary development access on the trusted network. No broad firewall changes have been made by this handoff. The backend currently calls `listen(port)` without a loopback-only host; actual reachability still depends on OS/network policy. Never expose MongoDB to the phone.

First request from the emulator/client: `GET http://10.0.2.2:5000/api/health`. Healthy response is HTTP 200 with `{"status":"ok"}`. HTTP 503 means the API cannot reach MongoDB. A connection timeout is a networking/server issue, not a JSON parsing issue.

### Android network permissions and debug HTTP

Main manifest (merge into your generated manifest):

```xml
<uses-permission android:name="android.permission.INTERNET" />
```

The starter has a main network configuration rejecting cleartext and a debug-only override allowing the two loopback development addresses. The generated app's `<application>` must reference `@xml/network_security_config`. Add your exact LAN IP to the **debug** configuration only if using Wi-Fi. Release must use HTTPS and must not disable certificate validation. Inspect the merged release manifest/configuration before building a release APK.

Native OkHttp requests are not governed by browser CORS. Do not add a fake `Origin` header: the backend rejects unexpected Origins on mutations. Keep `CLIENT_ORIGIN` as the web app's configured URL. A WebView is a separate browser context and has its own CORS/cookie behavior.

## 4. Accounts and roles

Initial local demo accounts use `ExamPrep123!` unless someone has changed them. Seeding preserves password and role changes:

| Role (case-sensitive API value) | Local email | Capabilities |
| --- | --- | --- |
| `Viewer` | `viewer@examprep.test` | Approved library, previews/downloads, ratings, feedback, own account |
| `Contributor` | `contributor@examprep.test` | Viewer capabilities plus uploads, My uploads and correction/resubmission |
| `Admin` | `admin@examprep.test` | Moderation, taxonomy, people/access, analytics, security events; can upload but cannot submit peer ratings/feedback |

All public registration creates `Viewer`; never send a role chooser as authority to the server. Contributor status and Admin grants come through an authorised Admin. Production rejects the known default demo Admin password. Demo accounts are for local demonstration, not public deployment.

### Session contract: cookie, not bearer authentication

1. `POST auth/login` with JSON email/password.
2. Read `{ "user": ... }` from the body and let the shared CookieJar process `Set-Cookie: examprep_session=...`.
3. Every protected request, including file bytes and image/PDF downloads, must use the cookie-aware client.
4. On startup, `GET auth/me` restores the user when a valid cookie is available. No refresh-token endpoint exists.
5. Session lifetime is eight hours; a subsequent login/confirmation can issue a replacement cookie. Do not trust locally decoded JWT contents as authority.
6. `POST auth/logout` returns 204, revokes **all** existing sessions for that account, and clears the cookie. Password/access changes also invalidate earlier sessions; change-password installs a new cookie for its caller.
7. Never put the server's `JWT_SECRET`, MongoDB URI, SMTP password, signing material or demo password into app configuration/resources.

The starter CookieJar intentionally keeps cookies in memory: process death requires login again. That is a valid initial implementation. If persistent login is added later, design app-private storage encrypted with a Keystore-backed key and exclude credentials/cookies from backup. Plain SharedPreferences/DataStore or an offline Room cache do not themselves encrypt session secrets. Never log Cookie/Set-Cookie, password bodies or recovery tokens. Browser HttpOnly is not encryption or secure storage for a native client.

Clear user-specific screens/caches when switching accounts. For logout network failure, clear local data if the user chooses local sign-out, but clearly distinguish it from confirmed server revocation; do not claim all devices were signed out when the server was unreachable.

### Admin confirmation

Every state-changing `/admin/*` request requires password confirmation within the previous 10 minutes. An unconfirmed request returns HTTP **428** and has not performed the requested mutation.

Show an Admin password dialog → `POST auth/reauthenticate` with `{ "password": "..." }` → CookieJar saves the replacement cookie → retry the original operation **once**. Cancel means no action. Do not cache the password. Coordinate simultaneous 428 responses through one confirmation UI. Confirmation is not MFA, does not grant Admin status and is limited to five attempts per account per 15 minutes.

An HTTP 401 from login means credentials failed; a 401 from confirmation means the confirmation failed. Do not automatically discard a valid session on these two public/action-specific failures. A 401 from a normal protected request means the session needs reauthentication. HTTP 403 can mean suspension, verification requirements, or missing role; preserve and show the server message rather than retrying indefinitely.

## 5. Complete route inventory

All paths below are relative to `/api/`. JSON is the default request/response format. IDs are MongoDB ObjectId strings, 24 hex characters. `id` is a placeholder, not a literal URL segment. See `android-openapi.json` for structured schemas and parameters.

### Public identity and session

| Method/path | Request | Success |
| --- | --- | --- |
| `GET health` | None | 200 `{status}` or 503 |
| `POST auth/register` | `{name,email,password}` | 201 `{user}` + cookie, **or** `{verificationRequired:true,message}` without a session |
| `POST auth/login` | `{email,password}` | 200 `{user}` + cookie |
| `POST auth/logout` | No body; current cookie if present | 204, no JSON |
| `GET auth/me` | Session | 200 `{user}` |
| `POST auth/forgot-password` | `{email}` | 200 `{message}`; generic response |
| `POST auth/reset-password` | `{token,password}` | 200 `{message}`, then sign in |
| `POST auth/verify-email` | `{token}` | 200 `{message}`; refresh user or sign in |
| `POST auth/resend-verification` | `{email}` | 200 `{message}`, generic response |

### Own account and taxonomy reads

| Method/path | Request | Success |
| --- | --- | --- |
| `GET auth/profile` | Session | `{user,ratings,uploadCount}` |
| `PATCH auth/profile` | `{name}` | `{user}`; email/role editing is unsupported here |
| `POST auth/change-password` | `{currentPassword,password}` | `{message}` + replacement cookie |
| `POST auth/reauthenticate` | Admin session + `{password}` | `{message}` + confirmation cookie |
| `GET auth/notifications` | Session | `{notifications,unread}` |
| `PATCH auth/notifications/{id}/read` | No body | `{notification}`; recipient only |
| `GET subjects` | Session | `{subjects:[...]}`; each subject embeds `clos` |

Rating history shows the latest 100 ratings with an approved populated resource; notifications show the latest 100 entries. These endpoints have no pagination parameter. There is no mark-all-read, delete-notification, email-edit or profile-avatar endpoint.

### Resources

| Method/path | Allowed role | Request / result |
| --- | --- | --- |
| `GET resources` | Any signed-in role | Filters below; `{resources,total,page,pages}`; approved only |
| `GET resources/mine` | Contributor/Admin | Same filters; own submissions across statuses |
| `POST resources` | Contributor/Admin | Multipart; 201 `{resource}`, status pending |
| `GET resources/{id}` | Signed in, with visibility permission | `{resource}` with personal feedback/helpful count |
| `GET resources/{id}/file` | Signed in, with file permission | Raw file bytes; optional `download=1` |
| `PUT resources/{id}/resubmit` | Contributor/Admin, owner of a rejected resource | Multipart; `{resource}`, returns to pending |
| `PUT resources/{id}/rating` | Viewer/Contributor | `{stars:1..5}`; `{resource}` |
| `PUT resources/{id}/feedback` | Viewer/Contributor | `{kind,reason}`; `{message}` |

Pending/rejected/archived metadata is visible to the owner and Admin. Unapproved file bytes are available **only to Admin**, including when the owner can see metadata. Another student's private resource generally returns 404. Android must reproduce this rule instead of assuming upload ownership permits preview. Admins can preview all statuses. Approved files are downloadable by authenticated roles.

One star-rating and one feedback classification per user/resource. `kind` is `helpful`, `inaccurate` or `outdated`. Reporting requires a trimmed reason of 3–500 characters. Helpful reason is optional. Changed feedback replaces the previous classification. Identical replay does not reopen a resolved report. Notifications for an actor/resource/action are suppressed within a 15-minute window.

### Admin (all writes also require recent confirmation)

| Method/path | Body or parameters | Success |
| --- | --- | --- |
| `GET admin/resources` | `status=pending|approved|rejected|archived|flagged` plus resource filters | Resource page; default pending |
| `PATCH admin/resources/{id}` | `{status:"approved"}` or `{status:"rejected",reason}` | `{resource}`; pending submissions only |
| `GET admin/resources/{id}/reports` | None | `{reports}` latest 100 unresolved inaccurate/outdated feedback entries |
| `PATCH admin/resources/{id}/details` | Any supported change: `subject`, `clo`, `recommended`, `status`, `resolveReports` | `{resource}` **unpopulated** record |
| `DELETE admin/resources/{id}` | None | 204; permanently deletes file/ratings/feedback |
| `GET admin/users?page=1` | Page; fixed 20 accounts/page | `{users,total,page,pages}` |
| `PATCH admin/users/{id}/promote` | None | `{user}`; Viewer → Contributor shortcut |
| `PATCH admin/users/{id}/access` | `{role}` and/or `{suspended:boolean}` | `{user}`; cannot change own Admin access |
| `GET admin/analytics` | None | Analytics object described below |
| `GET admin/security-events` | None | `{events}` latest 100 |
| `POST admin/subjects` | `{code,name}` | 201 `{subject}` |
| `PUT admin/subjects/{id}` | `{code,name}` | `{subject}` |
| `DELETE admin/subjects/{id}` | None | 204; blocked when resources use the subject |
| `POST admin/subjects/{id}/clos` | `{code,description}` | 201 `{subject}` |
| `PUT admin/subjects/{id}/clos/{cloId}` | `{code,description}` | `{subject}` |
| `DELETE admin/subjects/{id}/clos/{cloId}` | None | 204; blocked when resources use the CLO |

`details.status` supports only `archived` or `pending`. Restore from archive must go to pending before faculty approval. `recommended` and `resolveReports` must be JSON booleans. For tag corrections, subject/CLO must be a valid matching pair. After details changes, refetch `GET resources/{id}` if the screen needs subject/uploader objects and rating aggregates. Archive is reversible; delete is destructive and needs an explicit user confirmation.

`admin/analytics` returns `resources:[{_id:<status>,count}]`, `users:[{_id:<role>,count}]`, `bySubject:[{_id,name,count}]`, `topRated:[{_id,title,clo,average,count}]`, `unresolvedReports` and `enabledAccounts`. Empty groups may be absent. Enabled accounts are not a measurement of live users. CSV export is implemented in the web client, not a separate API; Android can generate its own export from this response.

## 6. Filters, enums and validation

Resource list query parameters (omit unset values):

| Name | Values / behavior |
| --- | --- |
| `q` | Trimmed title/description query, max 120 characters; not file-content search |
| `subject`, `clo` | Actual ObjectId strings from `GET subjects`; UI resets CLO when subject changes |
| `type` | `pdf`, `png`, `jpeg`, `txt`; **jpeg**, not jpg |
| `category` | `notes`, `past-paper`, `code`, `diagram`, `other` |
| `from`, `to` | `YYYY-MM-DD`; inclusive UTC day boundaries; from ≤ to |
| `minRating` | Numeric 0–5; average-star threshold |
| `sort` | `newest` (default), `oldest`, `rating`, `relevance` |
| `page` | 1-based; server caps at 10,000 |
| `limit` | 1–50; default 12 |

Example: `resources?subject=<id>&clo=<id>&category=code&type=txt&minRating=4&sort=rating&page=1&limit=12`.

Reset page to 1 when filters change. Clear incompatible CLO after selecting a different subject. Debounce search or submit explicitly; cancel stale calls instead of fetching every recomposition. Empty lists can have `pages:0` and `page:1`; show a proper empty state. Relevance is basic title-match priority plus recommendations, not a full-text search engine.

| Field | Validation |
| --- | --- |
| Registration/profile name | Trimmed 2–80 characters |
| Email | Valid format, max 254 characters, lowercased; optional allowed-domain policy is server configuration |
| New/login password | At least 10 characters, at most **72 UTF-8 bytes**; character count alone is insufficient for Unicode passwords |
| Resource title | Trimmed 3–150 characters |
| Resource description | 0–2,000 characters |
| Upload `language` | `plain`, `cpp`, `python`, `latex`; independent from category |
| Rejection/report reason | 3–500 characters for required reasons |
| Subject code/name | Code 2–20, letters/numbers/spaces/hyphens (uppercased); name 2–100 |
| CLO code/description | Code 1–20 (uppercased, unique within subject); description 3–300 |

Use enums with an unknown-value fallback in UI/domain mapping so a future server addition does not crash the app. Store timestamps as ISO UTC strings/Instant and format for the user's locale. Keep ID strings separate from display labels.

## 7. JSON mapping: do not confuse `id` and `_id`

Public users return `id`, but database-backed resources, subjects, embedded CLOs, notifications and reports use `_id`. Gson's `@SerializedName("_id")` or your chosen converter's equivalent is required.

```json
{
  "user": {
    "id": "000000000000000000000001",
    "name": "Example Student",
    "email": "student@example.edu",
    "role": "Viewer",
    "suspended": false,
    "emailVerified": false
  }
}
```

Example resource list entry (illustrative IDs, not actual demo IDs):

```json
{
  "_id": "000000000000000000000010",
  "title": "Python revision example",
  "description": "A short example",
  "category": "code",
  "language": "python",
  "recommended": false,
  "subject": {
    "_id": "000000000000000000000020",
    "code": "CS-220",
    "name": "Data Structures",
    "clos": [{"_id":"000000000000000000000030","code":"CLO-1","description":"Explain data structures."}]
  },
  "clo": "000000000000000000000030",
  "cloInfo": {"_id":"000000000000000000000030","code":"CLO-1","description":"Explain data structures."},
  "uploader": {"_id":"000000000000000000000002","name":"Example Contributor"},
  "originalName": "example.txt",
  "mimeType": "text/plain",
  "size": 123,
  "status": "approved",
  "rejectionReason": "",
  "averageRating": 4.5,
  "ratingCount": 2,
  "myRating": 4,
  "createdAt": "2026-11-02T00:00:00.000Z",
  "updatedAt": "2026-11-02T00:00:00.000Z"
}
```

`GET resources/{id}` adds `myFeedback` (empty/helpful/inaccurate/outdated) and `helpfulCount`. Rating/list/upload responses do not guarantee these fields. Optional review fields and timestamps may be absent; populated subject/uploader may be null if a referenced record no longer exists. Ignore unknown fields such as Mongoose `__v` instead of failing deserialization. The details mutation returns raw subject/uploader ID strings, so it uses a separate DTO/schema in the API contract.

Notifications use `{_id,user,message,resource?,read,createdAt,updatedAt}`; resource is an ID, not a populated object, and may refer to a removed file. Handle a subsequent 404 gracefully. Report `user` and event `actor` are populated name/ID objects or null. Rating history entries populate `resource` with `_id`/`title` only.

## 8. Upload, preview and download correctly

### Multipart submission

Use the Android system document picker (`OpenDocument`/Storage Access Framework). Obtain a `content://` URI, then stream through `ContentResolver`; do not try to turn every URI into a filesystem path. Inspect display name, MIME and size; if size is unknown, enforce the byte limit while streaming/copying. Prefer a bounded private cache file for a repeatable upload body and delete it after success/failure. Document providers can revoke access; show a recoverable error.

Multipart keys must be exactly:

```text
title        required text
description  optional text (default empty)
subject      required subject ID
clo          required CLO ID belonging to subject
category     optional enum (default notes)
language     optional enum (default plain)
file         exactly one binary part; include filename and matching MIME
```

Accepted extensions/MIME: `.pdf` → `application/pdf`; `.png` → `image/png`; `.jpg`/`.jpeg` → `image/jpeg`; `.txt` → `text/plain` with valid UTF-8 plain content. Code/formula sources must be uploaded as `.txt`; `.py`, `.cpp`, `.tex`, HTML, ZIP, video and Office formats are not currently accepted. Do not silently rename an incompatible file and claim validation succeeded.

File maximum: **25 × 1024 × 1024 bytes**. Account maximum: **250 MiB / 100 resources** across all statuses. One active upload per account; four per server process. Twenty upload/resubmit attempts per account per 15 minutes. Android should run one foreground upload at a time with progress and cancellation. Do not silently retry a POST upload after an ambiguous timeout: the server might already have created a submission. Refresh My uploads and let the user decide; no idempotency-key API currently exists.

For resubmission, the same multipart fields plus a corrected file go to `PUT resources/{id}/resubmit`. Only the owner of a rejected resource may do this. Preserve the existing title/description/category/language/subject/CLO in the edit form. It goes back to pending, and previous review feedback is cleared after acceptance. There is no generic student edit/delete endpoint for approved submissions.

### File bytes and native previews

Use the **same authenticated HTTP client** to request `resources/{id}/file` or `?download=1`. This endpoint returns binary data, not a JSON URL. Stream to private cache or a destination the user selected. Check HTTP status before treating a response as a file; a JSON 401/403 error is not a PDF.

- PDF: download to app-private cache and use an Android PDF rendering approach, or share a local content URI through FileProvider to an installed viewer. Validate size/timeouts and clean up temporary files.
- PNG/JPEG: image loader must use the cookie-aware OkHttp client or load a private cached file. A separate default image client will receive 401.
- TXT: bounded UTF-8 preview; match the existing 512 KiB preview cap if desired. C++/Python highlighting and LaTeX rendering are client rendering features, not separate API endpoints.
- If using a WebView for local highlighting/KaTeX, package trusted renderer assets, escape untrusted text, disable file/content access and JS bridges unless specifically needed, and prevent arbitrary navigation. Never interpolate uploaded text as trusted HTML/JavaScript. Native rendering or plain-text fallback is acceptable for an initial milestone.
- Opening the protected HTTP URL in Chrome/external apps will not automatically share the native client's cookies. Download authenticated bytes first. Avoid leaking the session cookie to an external viewer or to a different host.
- Storage Access Framework supports choosing a save destination without broad storage access. Do not request broad storage/media permissions solely to use the system document picker. Exported files are outside the app's private cache and may remain after logout; make this an explicit user choice.

## 9. Error and retry policy

Typical error body: `{ "message": "Human-readable reason" }`. HTTP 204 has no body. A proxy/network failure may return non-JSON; keep a safe fallback.

| Status | Android behavior |
| --- | --- |
| 400 | Show validation/link-expiry error; preserve entered form values |
| 401 | Credential/confirmation error on those operations; otherwise leave protected screens and require login |
| 403 | Explain suspension, verification or permission restriction; no automatic privilege retry |
| 404 | Resource unavailable/private/deleted; return to a usable screen |
| 409 | Refresh stale state or resolve duplicate/in-use conflict |
| 413 | File size/account quota problem; do not keep retrying |
| 428 | Admin confirmation dialog; retry original mutation once after successful confirmation |
| 429 | Respect `Retry-After` seconds, show countdown; disable repeated submission |
| 500/503 | Explain temporary server/database/email availability issue; manual retry or bounded safe-read retry |
| Network timeout/offline | Keep forms; avoid assuming writes succeeded or failed; refresh state before repeating a write |

Do not set a global OkHttp Authenticator to keep retrying credentials: this backend has no token-refresh operation. Do not poll notifications/search rapidly. Use pull-to-refresh or lifecycle-aware refresh. Multiple limits apply at once; see SECURITY.md for the complete table. Automatic background retries and WorkManager need idempotent server behavior before being used for uploads or destructive Admin operations.

## 10. Verification/recovery links and mobile limitations

The backend currently generates web URLs using `CLIENT_ORIGIN`:

```text
<web-origin>/verify-email#<64-hex-token>
<web-origin>/reset-password#<64-hex-token>
```

Token is the **fragment**, not a `?token=` query parameter. Reset token lifetime is 30 minutes; verification is 24 hours. Tokens are single-use. Initial mobile implementation can let the web page complete the flow, then return to the app and sign in/refresh the user.

For native handling, configure verified HTTPS App Links for the actual public web domain and these paths; deploy the site's association file for the Android package/signing certificate. Read the fragment in the receiving Activity, validate the host/path/token format, and call the existing JSON endpoint. Do not add a custom unverified scheme as a shortcut for production recovery links. The domain, signing certificate and App Links association are not yet configured.

In local preview email mode, the mail file lives on the PC at `server/.mail-preview/`, not on the phone. A link containing `localhost:5173` cannot reach the PC from an emulator as-is. For local testing, complete it in the PC browser, or deliberately replace the link's host with the emulator-reachable host when the web server is reachable, or pass its fragment to a debug-only native link-entry screen. Never change production link hosts blindly. Native login itself does not require changing `CLIENT_ORIGIN`.

## 11. Screens and development sequence

### First working milestone

1. Create Android project and add network configuration/HTTP client.
2. Show backend health state using the emulator base URL.
3. Implement login with memory CookieJar and `auth/me` restoration during the process.
4. Load subjects and approved library; implement paging/search/filters.
5. Open resource detail and download a TXT/PDF with the same session.
6. Implement logout, confirm revoked-cookie behavior and clear user state.

### Full functional parity

7. Registration, optional verification-required flow, recovery and new-password forms.
8. Rating and helpful/inaccurate/outdated reporting; feedback errors and rate-limit countdown.
9. Contributor navigation: upload picker/metadata/progress, My uploads, rejection feedback and resubmission.
10. Account name editing, password change, rating history, notifications/mark-read.
11. Admin navigation: pending/rejected/approved/archived/flagged lists, preview, approve/reject, report resolution, tag correction, recommendation, archive/restore/delete.
12. Admin password confirmation coordinator, People/access, Subjects/CLO CRUD, analytics/export, Security events.
13. Native preview polish, accessibility, rotation/process-death states, App Links and release security review.

Initial UI states for every list/form: loading, content, empty, recoverable error, offline and submission-in-progress. Block duplicate taps. Use server-returned role to select navigation, but treat server responses as authority. Refresh identity after role/access changes; they may revoke the current mobile session.

## 12. Android acceptance checklist

- Emulator health/login/library work without running the web frontend.
- Session cookie is sent on JSON, multipart and file requests; replaced/deleted cookies are handled.
- App restart behavior matches the chosen memory/persistent session design.
- Role navigation and backend 401/403/404 restrictions are correct; Viewer upload attempts fail.
- Unapproved file ownership rules are respected; approve/reject/resubmit workflow works across accounts.
- All filters compose; stale search is cancelled; pagination handles empty lists.
- PDF/image/TXT downloads retain original bytes; no JSON errors saved as files.
- 25 MiB boundary, invalid MIME/extension, Unicode passwords and unknown-size URI cases are handled.
- Report replay does not spam notifications; rate limits show `Retry-After` instead of retry loops.
- Admin 428 opens one confirmation UI, cancel makes no change, successful confirmation retries once, expiry asks again.
- Logout invalidates copied cookies and signs out other devices; password change uses the new cookie.
- Suspension/demotion revocation is handled on the next API request.
- Notification links to deleted resources fail gracefully; report/analytics absent groups do not crash.
- Rotation/back navigation/process death do not duplicate writes or retain Admin passwords.
- Release cannot use local HTTP, trust-all TLS or body/cookie logging. No secrets in APK or backups.
- Test at least one emulator and a physical device, document Android-specific results, and review accessibility.

Backend/web currently have 39 passing API/security tests plus a Chrome workflow check. Those results are a reference baseline only; Android needs its own repository/network tests and instrumented UI tests. A production host, SMTP acceptance, verified App Links, Android signing key and Play publishing configuration are still operator/release tasks.

## 13. Copyable brief for the Android developer

> Build a native Kotlin/Jetpack Compose Android client named ExamPrepAndroid for this existing Express/MongoDB backend. Read docs/ANDROID-HANDOFF.md, docs/android-openapi.json and docs/SECURITY.md before implementation. Reuse the backend; do not embed database credentials or replace cookie sessions with invented bearer-token endpoints. Start with health, login using a shared OkHttp CookieJar, auth/me, approved library, authenticated file download and logout. Use http://10.0.2.2:5000/api/ on the standard emulator with debug-only HTTP configuration. User DTOs use id; resource/subject/CLO DTOs use _id. Implement Viewer, Contributor and Admin navigation, 428 Admin password confirmation with a single retry, Retry-After handling, multipart document-picker uploads, and server visibility rules. Build remaining screens in the milestone order in the handoff. Keep the existing web app usable. Do not claim an Android build/test passes until Gradle and device checks actually run.

## Official references

- [Android architecture recommendations](https://developer.android.com/topic/architecture/recommendations): layers, repositories and Compose UI.
- [Emulator address space](https://developer.android.com/studio/run/emulator-networking-address): host-loopback alias.
- [Android network security configuration](https://developer.android.com/privacy-and-security/security-config): cleartext and debug configuration.
- [Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files): document selection and saving.
- [Android App Links/deep links](https://developer.android.com/training/app-links): native link handling and verification.
- [Retrofit project](https://github.com/square/retrofit), [OkHttp CookieJar source](https://github.com/square/okhttp/blob/master/okhttp/src/commonJvmAndroid/kotlin/okhttp3/CookieJar.kt): select compatible versions from the maintainers; integrate cookie handling explicitly.
