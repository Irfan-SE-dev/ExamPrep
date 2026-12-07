# ExamPrep Android: complete agent handoff

Prepared 3 November 2026. Give this single file to the agent that will implement the Android app.

## Task for the receiving agent

Implement a native Kotlin/Jetpack Compose Android client for the existing ExamPrep Express/MongoDB system. This file contains the development brief, full API contract, security/operations notes and integration starter source. Treat the embedded snippets as starting points, not a compiled application.

1. If you have the existing workspace, inspect its instructions and current backend source before coding. The workspace used to prepare this handoff was C:/Users/irfan/OneDrive/Desktop/SCD_Project.
2. Create the Android project in an android/ subdirectory when working in that workspace, unless the user supplies a separate Android project/location. Preserve the existing React application, backend, database and private uploaded files.
3. Inspect the installed Android Studio/SDK/JDK/Gradle toolchain. Create a compatible project and pin dependency versions that you can resolve and verify. The examples do not include a tested Gradle version matrix.
4. Implement the first working milestone: emulator health check, cookie-based login, auth/me, approved library, authenticated file download, logout. Then implement the remaining screens in the development sequence below. The requested outcome is a working app, not only a plan or more documentation.
5. Keep backend permission rules authoritative. Do not invent bearer-token/refresh-token endpoints, embed server secrets, connect directly to MongoDB, weaken TLS, or bypass the Admin confirmation flow.
6. Run applicable build/tests and emulator/device checks when available. Report exact checks performed and any remaining limitations. Do not claim Android compilation or device verification based on the existing backend/web tests.
7. The previously verified baseline was 39 API/security tests, a production web build, and a Chrome workflow check. The Android app has not yet been built. Recheck the repository's actual state rather than treating this historical baseline as a new test run.

If you only received this document, you can create the Android client from the embedded contract, but you will still need access to a running backend or the backend repository to complete live integration testing. This document contains no live server secrets, database data, uploaded resource files, signing keys, or production hosting credentials. Ask for missing external access only when the dependent work requires it; continue independent local implementation.

## How this file is organised

- Part A: full development/setup brief and all route descriptions.
- Part B: existing security controls and operating configuration.
- Part C: Kotlin and Android network configuration starter files.
- Part D: full OpenAPI 3.0.3 JSON, covering all 40 explicit backend API operations. Extract the fenced JSON to android-openapi.json if needed.

Current backend source takes precedence if it differs from this snapshot. Embedded relative paths describe the original repository layout.

---

# Part A: development brief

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


---

# Part B: security and operating notes


## Embedded source: docs/SECURITY.md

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


## Embedded source: docs/OPERATIONS.md

# Configuration, hosting and backups

## Email and university domains

Defaults preserve the existing local demo: verification is optional, all syntactically valid email domains can register, and account messages are saved as private local JSON previews. Add the following to `server/.env` when ready; keep real credentials out of source control:

```dotenv
# Exact domains, comma-separated; empty permits any valid email domain.
ALLOWED_EMAIL_DOMAINS=
REQUIRE_EMAIL_VERIFICATION=false
MAIL_MODE=preview
# For real delivery, set MAIL_MODE=smtp and configure your provider:
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

Set `ALLOWED_EMAIL_DOMAINS` to the university's actual approved domains; the application does not guess them. Changing this affects new registrations, not existing accounts. Before enabling required verification, existing users should verify using Account & updates → Send verification email; otherwise they will need Resend verification at login. Seeded demo addresses cannot receive real email and should not be used for live operation.

Use port 465 with `SMTP_SECURE=true` only when your provider requests implicit TLS; port 587 normally upgrades with STARTTLS. `SMTP_FROM` must be a sender approved by that provider. Configure and test delivery with an account you control, including spam-folder checks. Production refuses local email preview delivery. Local preview files contain sensitive account links: do not publish them or include them in submissions. Clear obsolete previews after testing if desired. A custom `MAIL_PREVIEW_DIR` can move them outside the project.

Verification enforcement does not silently enable itself when SMTP is configured. `REQUIRE_EMAIL_VERIFICATION=true` is the explicit switch. If a registration email cannot be sent after account creation, fix delivery and use Resend verification for that address.

## Deployment checklist

This project needs a Node server, MongoDB, and persistent file storage. A frontend-only static deployment is insufficient.

1. Install dependencies in root/client/server using the lockfiles, then `npm run build`.
2. Supply a strong `JWT_SECRET`, private `MONGODB_URI`, `NODE_ENV=production`, and `CLIENT_ORIGIN=https://your-real-host`.
3. Mount a persistent directory for `UPLOAD_DIR`; do not use ephemeral container storage for files. MongoDB must also persist across restarts.
4. Configure SMTP and a verified sender. Set approved registration domains and verification policy.
5. Run `npm start` behind an HTTPS reverse proxy. Forward API and app requests to the same server; configure upload limits/timeouts to allow 25 MiB files plus multipart overhead. Direct development Vite hosting is unnecessary in production.
6. Bootstrap a real admin through a controlled database operation; do not publish demo credentials. Disable or remove demo accounts before public use. There is no public create-admin endpoint.
7. Verify health, login/cookies, upload, approval, preview/download, reporting, account emails and persistence after restart against the actual deployed environment.
8. Confirm backup and restore, proxy/rate-limit behavior, host monitoring, resource limits, institution policy, and user acceptance before treating the deployment as production ready.

Production login rejects the original `ExamPrep123!` Admin password. Change it locally before deploying. Admin mutations now prompt for password confirmation every 10 minutes. Logout signs out all devices for the account. Read SECURITY.md for exact request/upload limits and proxy configuration. Set `TRUST_PROXY_HOPS` only to the exact trusted proxy hop count; retain zero for direct local access. Add edge/proxy request-body and connection timeouts and size memory for at most four buffered uploads per worker plus application overhead.

No hosting account, public domain or SMTP credential was provided for the local implementation. No remote deployment or live email-delivery claim is implied.

## Backup and restore procedure

The submission ZIP is a source snapshot, not a data backup. Preserve all three separately:

- MongoDB data for the configured database, using MongoDB Database Tools (`mongodump` and `mongorestore`) or managed provider snapshots.
- The entire configured private `UPLOAD_DIR` with original generated filenames.
- Server environment configuration and secrets in secure storage accessible only to operators.

For a consistent local backup, stop writes by shutting down the app, take a database dump, copy the upload directory, and retain the matching environment configuration securely. Restart the app after capture. Store the backup outside this project and test recovery into a separate database/upload directory. A successful test proves records still point to the matching files and preview/download bytes are readable. Do not restore over your current database merely to test a backup.

Automated off-device backups and an actual restoration drill are operator tasks still to be completed for the chosen hosting environment.



---

# Part C: integration starter files


## File: docs/android-starter/README.md

````markdown
# Android integration snippets

These are starter source files, **not** a complete Android/Gradle project. They have not been compiled with an Android SDK. Create the Empty Activity project described in `../ANDROID-HANDOFF.md`, resolve compatible Retrofit/OkHttp/Gson dependencies, then copy the Kotlin files into `app/src/main/java/com/examprep/android/data/remote/` (or adjust their packages).

Use one `ApiClient` instance in the application dependency container. Its `SessionCookieJar` is intentionally memory-only. The starter covers initial client integration; `../android-openapi.json` specifies the complete endpoint inventory, including all Admin/taxonomy endpoints.

Network configuration files are arranged by Android source set:

- Copy `src/main/res/xml/network_security_config.xml` into the generated project's matching path.
- Copy `src/debug/res/xml/network_security_config.xml` into its matching debug path. Debug permits HTTP only to `10.0.2.2` and `127.0.0.1`; add an exact development LAN IP only if needed.
- Add `android.permission.INTERNET` to the main manifest and `android:networkSecurityConfig="@xml/network_security_config"` to its existing `<application>`. Preserve the generated Activity/theme declarations.

Create a debug client with `ApiClient("http://10.0.2.2:5000/api/")`. A release build must supply the real HTTPS base URL. Do not ship a placeholder production hostname or a localhost endpoint as the release URL.

Retrofit methods return `Response<T>` intentionally: repositories must inspect HTTP 401/403/428/429 and error JSON, and must handle HTTP 204 without expecting JSON. Do not mistake an HTTP error for a successful parsed response.

The upload method accepts one file part and six text parts. Obtain a `content://` document with the system picker and stream/copy it with a 25 MiB bound. Do not call `uri.path` and assume it is a normal file path. Use a bounded repeatable cached upload body for explicit user-initiated retries.

Basic repository sequence:

```kotlin
val client = ApiClient("http://10.0.2.2:5000/api/")
val response = client.api.login(LoginRequest(email, password))
if (response.isSuccessful) {
    val user = requireNotNull(response.body()?.user)
    // Publish user to the ViewModel, then request the library through client.api.
} else {
    // Parse {message} from errorBody safely and show it; do not retry in a loop.
}
```

When an Admin mutation returns 428, obtain a password from a UI dialog, call `reauthenticate`, then retry that original operation at most once after success. The cookie jar automatically receives the updated confirmation cookie. Do not store the password or perform a nested blocking network call inside an OkHttp interceptor.

For a successful logout (204), call `client.cookies.clear()` and remove user-specific state. For file downloads, use `@Streaming`, inspect status, and write/close `ResponseBody` on a suitable dispatcher. External browser apps do not inherit these cookies.
````

## File: docs/android-starter/ApiClient.kt

```kotlin
package com.examprep.android.data.remote

import java.util.concurrent.TimeUnit
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

class ApiClient(baseUrl: String) {
    init { require(baseUrl.endsWith("/api/")) { "Expected an absolute base URL ending with /api/" } }

    val cookies = SessionCookieJar(baseUrl.toHttpUrl())
    val http = OkHttpClient.Builder()
        .cookieJar(cookies)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .callTimeout(180, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        // No body/cookie logging, trust-all TLS, or password/refresh interceptor.
        .build()

    val api: ExamPrepApi = Retrofit.Builder()
        .baseUrl(baseUrl)
        .client(http)
        .addConverterFactory(GsonConverterFactory.create())
        .build()
        .create(ExamPrepApi::class.java)
}
```

## File: docs/android-starter/SessionCookieJar.kt

```kotlin
package com.examprep.android.data.remote

import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl

/** Memory-only cookies. Recreate process -> sign in again. Never log or persist these as plain text. */
class SessionCookieJar(private val origin: HttpUrl) : CookieJar {
    private val stored = mutableListOf<Cookie>()

    private fun sameOrigin(url: HttpUrl): Boolean =
        url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (!sameOrigin(url)) return
        val now = System.currentTimeMillis()
        cookies.filter { it.name == "examprep_session" }.forEach { incoming ->
            stored.removeAll {
                it.name == incoming.name && it.domain == incoming.domain && it.path == incoming.path
            }
            // A Set-Cookie deletion must remove the earlier session rather than retaining it.
            if (incoming.expiresAt > now && incoming.matches(url)) stored.add(incoming)
        }
        stored.removeAll { it.expiresAt <= now }
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        stored.removeAll { it.expiresAt <= System.currentTimeMillis() }
        return if (sameOrigin(url)) stored.filter { it.matches(url) } else emptyList()
    }

    @Synchronized
    fun clear() = stored.clear()
}
```

## File: docs/android-starter/ExamPrepApi.kt

```kotlin
package com.examprep.android.data.remote

import com.google.gson.annotations.SerializedName
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.*

data class LoginRequest(val email: String, val password: String)
data class RegisterRequest(val name: String, val email: String, val password: String)
data class PasswordRequest(val password: String)
data class EmailRequest(val email: String)
data class TokenRequest(val token: String)
data class ResetRequest(val token: String, val password: String)
data class ChangePasswordRequest(val currentPassword: String, val password: String)
data class ProfileRequest(val name: String)
data class RatingRequest(val stars: Int)
data class FeedbackRequest(val kind: String, val reason: String = "")
data class ReviewRequest(val status: String, val reason: String? = null)
data class UserDto(val id: String, val name: String, val email: String, val role: String,
                   val suspended: Boolean, val emailVerified: Boolean)
data class AuthResponse(val user: UserDto?, val verificationRequired: Boolean?, val message: String?)
data class UserResponse(val user: UserDto)
data class MessageResponse(val message: String)
data class HealthResponse(val status: String)
data class CloDto(@SerializedName("_id") val id: String, val code: String, val description: String)
data class SubjectDto(@SerializedName("_id") val id: String, val code: String, val name: String, val clos: List<CloDto>)
data class SubjectsResponse(val subjects: List<SubjectDto>)
data class PersonRef(@SerializedName("_id") val id: String, val name: String)
data class ResourceDto(
    @SerializedName("_id") val id: String,
    val title: String,
    val description: String?, val category: String?, val language: String?,
    val recommended: Boolean?, val subject: SubjectDto?, val clo: String?, val cloInfo: CloDto?,
    val uploader: PersonRef?, val originalName: String?, val mimeType: String?, val size: Long?,
    val status: String, val rejectionReason: String?, val createdAt: String?, val updatedAt: String?,
    val averageRating: Double?, val ratingCount: Int?, val myRating: Int?,
    val myFeedback: String?, val helpfulCount: Int?
)
data class ResourceResponse(val resource: ResourceDto)
data class ResourcePage(val resources: List<ResourceDto>, val total: Int, val page: Int, val pages: Int)
data class NotificationDto(@SerializedName("_id") val id: String, val message: String,
                           val resource: String?, val read: Boolean, val createdAt: String?)
data class NotificationsResponse(val notifications: List<NotificationDto>, val unread: Int)
data class NotificationResponse(val notification: NotificationDto)

/** Core integration surface. Full Admin/taxonomy contracts are in android-openapi.json. */
interface ExamPrepApi {
    @GET("health") suspend fun health(): Response<HealthResponse>
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): Response<UserResponse>
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): Response<AuthResponse>
    @GET("auth/me") suspend fun me(): Response<UserResponse>
    @POST("auth/logout") suspend fun logout(): Response<Unit>
    @POST("auth/reauthenticate") suspend fun reauthenticate(@Body body: PasswordRequest): Response<MessageResponse>
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailRequest): Response<MessageResponse>
    @POST("auth/resend-verification") suspend fun resendVerification(@Body body: EmailRequest): Response<MessageResponse>
    @POST("auth/reset-password") suspend fun resetPassword(@Body body: ResetRequest): Response<MessageResponse>
    @POST("auth/verify-email") suspend fun verifyEmail(@Body body: TokenRequest): Response<MessageResponse>
    @PATCH("auth/profile") suspend fun updateProfile(@Body body: ProfileRequest): Response<UserResponse>
    @POST("auth/change-password") suspend fun changePassword(@Body body: ChangePasswordRequest): Response<MessageResponse>
    @GET("auth/notifications") suspend fun notifications(): Response<NotificationsResponse>
    @PATCH("auth/notifications/{id}/read") suspend fun markRead(@Path("id") id: String): Response<NotificationResponse>
    @GET("subjects") suspend fun subjects(): Response<SubjectsResponse>
    @GET("resources") suspend fun resources(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @GET("resources/mine") suspend fun myUploads(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @GET("resources/{id}") suspend fun resource(@Path("id") id: String): Response<ResourceResponse>
    @PUT("resources/{id}/rating") suspend fun rate(@Path("id") id: String, @Body body: RatingRequest): Response<ResourceResponse>
    @PUT("resources/{id}/feedback") suspend fun feedback(@Path("id") id: String, @Body body: FeedbackRequest): Response<MessageResponse>
    @Streaming @GET("resources/{id}/file")
    suspend fun file(@Path("id") id: String, @Query("download") download: String? = null): Response<ResponseBody>

    @Multipart @POST("resources")
    suspend fun upload(
        @Part("title") title: RequestBody,
        @Part("description") description: RequestBody,
        @Part("subject") subject: RequestBody,
        @Part("clo") clo: RequestBody,
        @Part("category") category: RequestBody,
        @Part("language") language: RequestBody,
        @Part file: MultipartBody.Part
    ): Response<ResourceResponse>

    @Multipart @PUT("resources/{id}/resubmit")
    suspend fun resubmit(
        @Path("id") id: String,
        @Part("title") title: RequestBody,
        @Part("description") description: RequestBody,
        @Part("subject") subject: RequestBody,
        @Part("clo") clo: RequestBody,
        @Part("category") category: RequestBody,
        @Part("language") language: RequestBody,
        @Part file: MultipartBody.Part
    ): Response<ResourceResponse>

    @GET("admin/resources") suspend fun moderation(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @PATCH("admin/resources/{id}") suspend fun review(@Path("id") id: String, @Body body: ReviewRequest): Response<ResourceResponse>
}
```

## File: docs/android-starter/src/main/res/xml/network_security_config.xml

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
</network-security-config>
```

## File: docs/android-starter/src/debug/res/xml/network_security_config.xml

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false" />
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">10.0.2.2</domain>
        <domain includeSubdomains="false">127.0.0.1</domain>
    </domain-config>
</network-security-config>
```


---

# Part D: complete machine-readable API contract

```json
{
  "openapi": "3.0.3",
  "info": {
    "title": "ExamPrep API: Android handoff",
    "version": "1.0.0",
    "description": "Source-derived contract, 2 November 2026. Cookie sessions; not bearer tokens. All Admin mutations require recent password confirmation (428 if missing). See ANDROID-HANDOFF.md and SECURITY.md. Native Android snippets are not a compiled app."
  },
  "servers": [
    {
      "url": "http://10.0.2.2:5000/api",
      "description": "Standard Android Studio emulator, debug HTTP only"
    },
    {
      "url": "http://localhost:5000/api",
      "description": "Requests run on development PC"
    }
  ],
  "security": [
    {
      "sessionCookie": []
    }
  ],
  "tags": [
    {
      "name": "Health"
    },
    {
      "name": "Auth"
    },
    {
      "name": "Account"
    },
    {
      "name": "Subjects"
    },
    {
      "name": "Resources"
    },
    {
      "name": "Admin"
    }
  ],
  "paths": {
    "/health": {
      "get": {
        "operationId": "health",
        "tags": [
          "Health"
        ],
        "summary": "Check API/database readiness",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "status": {
                      "type": "string",
                      "enum": [
                        "ok"
                      ]
                    }
                  },
                  "required": [
                    "status"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "503": {
            "description": "MongoDB unavailable",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "status": {
                      "type": "string",
                      "enum": [
                        "database unavailable"
                      ]
                    }
                  },
                  "required": [
                    "status"
                  ]
                }
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": []
      }
    },
    "/auth/register": {
      "post": {
        "operationId": "register",
        "tags": [
          "Auth"
        ],
        "summary": "Register a Viewer",
        "responses": {
          "201": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RegistrationResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "description": "Either creates a session and returns user, or requires email verification and returns no session. Role from payload is ignored.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 80
                  },
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  },
                  "password": {
                    "type": "string",
                    "minLength": 10,
                    "description": "Maximum 72 UTF-8 bytes, not merely 72 characters. Never log or persist."
                  }
                },
                "required": [
                  "name",
                  "email",
                  "password"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/login": {
      "post": {
        "operationId": "login",
        "tags": [
          "Auth"
        ],
        "summary": "Sign in and issue session cookie",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  },
                  "password": {
                    "type": "string",
                    "minLength": 10,
                    "description": "Maximum 72 UTF-8 bytes, not merely 72 characters. Never log or persist."
                  }
                },
                "required": [
                  "email",
                  "password"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/logout": {
      "post": {
        "operationId": "logout",
        "tags": [
          "Auth"
        ],
        "summary": "Revoke all existing sessions and clear cookie",
        "responses": {
          "204": {
            "description": "Success. No response body."
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "description": "Send current cookie when available. Also accepts missing/invalid cookies. Does not revoke newer sessions when an older cookie is replayed."
      }
    },
    "/auth/me": {
      "get": {
        "operationId": "currentUser",
        "tags": [
          "Auth"
        ],
        "summary": "Get current identity",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      }
    },
    "/auth/forgot-password": {
      "post": {
        "operationId": "forgotPassword",
        "tags": [
          "Auth"
        ],
        "summary": "Request password recovery email",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "description": "Generic response. Sending is subject to cooldown and recipient limits; no assurance an account exists or mail was delivered.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  }
                },
                "required": [
                  "email"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/reset-password": {
      "post": {
        "operationId": "resetPassword",
        "tags": [
          "Auth"
        ],
        "summary": "Consume reset token and replace password",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "token": {
                    "type": "string",
                    "minLength": 64,
                    "maxLength": 64,
                    "description": "Opaque single-use token from email URL fragment. Reset lifetime 30 minutes; verification 24 hours."
                  },
                  "password": {
                    "type": "string",
                    "minLength": 10,
                    "description": "Maximum 72 UTF-8 bytes, not merely 72 characters. Never log or persist."
                  }
                },
                "required": [
                  "token",
                  "password"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/verify-email": {
      "post": {
        "operationId": "verifyEmail",
        "tags": [
          "Auth"
        ],
        "summary": "Consume verification token",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "token": {
                    "type": "string",
                    "minLength": 64,
                    "maxLength": 64,
                    "description": "Opaque single-use token from email URL fragment. Reset lifetime 30 minutes; verification 24 hours."
                  }
                },
                "required": [
                  "token"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/resend-verification": {
      "post": {
        "operationId": "resendVerification",
        "tags": [
          "Auth"
        ],
        "summary": "Request another verification email",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "security": [],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "email": {
                    "type": "string",
                    "format": "email",
                    "maxLength": 254
                  }
                },
                "required": [
                  "email"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/profile": {
      "get": {
        "operationId": "profile",
        "tags": [
          "Account"
        ],
        "summary": "Get own profile, upload count and latest 100 approved-resource ratings",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Profile"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      },
      "patch": {
        "operationId": "updateProfile",
        "tags": [
          "Account"
        ],
        "summary": "Update own display name",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 80
                  }
                },
                "required": [
                  "name"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/change-password": {
      "post": {
        "operationId": "changePassword",
        "tags": [
          "Account"
        ],
        "summary": "Change password and revoke other sessions",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "currentPassword": {
                    "type": "string"
                  },
                  "password": {
                    "type": "string",
                    "minLength": 10,
                    "description": "Maximum 72 UTF-8 bytes, not merely 72 characters. Never log or persist."
                  }
                },
                "required": [
                  "currentPassword",
                  "password"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/reauthenticate": {
      "post": {
        "operationId": "confirmAdminPassword",
        "tags": [
          "Auth"
        ],
        "summary": "Confirm Admin mutations for 10 minutes",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "description": "Admin only. Replacement cookie carries confirmation timestamp. No role escalation.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "password": {
                    "type": "string",
                    "description": "Current password, maximum 72 UTF-8 bytes."
                  }
                },
                "required": [
                  "password"
                ]
              }
            }
          }
        }
      }
    },
    "/auth/notifications": {
      "get": {
        "operationId": "notifications",
        "tags": [
          "Account"
        ],
        "summary": "Get latest 100 own notifications",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "notifications": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/Notification"
                      }
                    },
                    "unread": {
                      "type": "integer"
                    }
                  },
                  "required": [
                    "notifications",
                    "unread"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      }
    },
    "/auth/notifications/{id}/read": {
      "patch": {
        "operationId": "readNotification",
        "tags": [
          "Account"
        ],
        "summary": "Mark own notification read",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "notification": {
                      "$ref": "#/components/schemas/Notification"
                    }
                  },
                  "required": [
                    "notification"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ]
      }
    },
    "/subjects": {
      "get": {
        "operationId": "subjects",
        "tags": [
          "Subjects"
        ],
        "summary": "List subjects with embedded CLOs",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "subjects": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/Subject"
                      }
                    }
                  },
                  "required": [
                    "subjects"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      }
    },
    "/resources": {
      "get": {
        "operationId": "resources",
        "tags": [
          "Resources"
        ],
        "summary": "List approved resources",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourcePage"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "q",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "maxLength": 120
            }
          },
          {
            "name": "subject",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "clo",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "type",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "pdf",
                "png",
                "jpeg",
                "txt"
              ]
            }
          },
          {
            "name": "category",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "notes",
                "past-paper",
                "code",
                "diagram",
                "other"
              ]
            }
          },
          {
            "name": "from",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC start day."
          },
          {
            "name": "to",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC end day."
          },
          {
            "name": "minRating",
            "in": "query",
            "required": false,
            "schema": {
              "type": "number",
              "minimum": 0,
              "maximum": 5
            }
          },
          {
            "name": "sort",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "newest",
                "oldest",
                "rating",
                "relevance"
              ]
            }
          },
          {
            "name": "page",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 10000,
              "default": 1
            }
          },
          {
            "name": "limit",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 50,
              "default": 12
            }
          }
        ]
      },
      "post": {
        "operationId": "uploadResource",
        "tags": [
          "Resources"
        ],
        "summary": "Submit a private pending resource",
        "responses": {
          "201": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "description": "Contributor/Admin. 25 MiB/file; 250 MiB/100 files per account; one concurrent account upload. Server-generated status.",
        "requestBody": {
          "required": true,
          "content": {
            "multipart/form-data": {
              "schema": {
                "$ref": "#/components/schemas/Upload"
              }
            }
          }
        }
      }
    },
    "/resources/mine": {
      "get": {
        "operationId": "myResources",
        "tags": [
          "Resources"
        ],
        "summary": "List own submissions across statuses",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourcePage"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "q",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "maxLength": 120
            }
          },
          {
            "name": "subject",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "clo",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "type",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "pdf",
                "png",
                "jpeg",
                "txt"
              ]
            }
          },
          {
            "name": "category",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "notes",
                "past-paper",
                "code",
                "diagram",
                "other"
              ]
            }
          },
          {
            "name": "from",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC start day."
          },
          {
            "name": "to",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC end day."
          },
          {
            "name": "minRating",
            "in": "query",
            "required": false,
            "schema": {
              "type": "number",
              "minimum": 0,
              "maximum": 5
            }
          },
          {
            "name": "sort",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "newest",
                "oldest",
                "rating",
                "relevance"
              ]
            }
          },
          {
            "name": "page",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 10000,
              "default": 1
            }
          },
          {
            "name": "limit",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 50,
              "default": 12
            }
          }
        ],
        "description": "Contributor/Admin only."
      }
    },
    "/resources/{id}": {
      "get": {
        "operationId": "resource",
        "tags": [
          "Resources"
        ],
        "summary": "Read visible resource metadata",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "Approved: authenticated roles. Otherwise owner/Admin. Adds myFeedback/helpfulCount; private resources may return 404."
      }
    },
    "/resources/{id}/resubmit": {
      "put": {
        "operationId": "resubmitResource",
        "tags": [
          "Resources"
        ],
        "summary": "Replace own rejected submission and request another review",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "Contributor/Admin owner only, rejected state required. New file required. Returns pending.",
        "requestBody": {
          "required": true,
          "content": {
            "multipart/form-data": {
              "schema": {
                "$ref": "#/components/schemas/Upload"
              }
            }
          }
        }
      }
    },
    "/resources/{id}/rating": {
      "put": {
        "operationId": "rateResource",
        "tags": [
          "Resources"
        ],
        "summary": "Set or replace own star rating",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceResponse"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "Viewer/Contributor only; approved resource. Repeated identical values do not send extra notifications.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "stars": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 5
                  }
                },
                "required": [
                  "stars"
                ]
              }
            }
          }
        }
      }
    },
    "/resources/{id}/feedback": {
      "put": {
        "operationId": "resourceFeedback",
        "tags": [
          "Resources"
        ],
        "summary": "Set helpful feedback or report inaccurate/outdated content",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Message"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "Viewer/Contributor, approved resource. One current entry. Identical resolved-report replay does not reopen it.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "helpful",
                      "inaccurate",
                      "outdated"
                    ]
                  },
                  "reason": {
                    "type": "string",
                    "maxLength": 500,
                    "description": "Required trimmed length 3+ for inaccurate/outdated; optional for helpful."
                  }
                },
                "required": [
                  "kind"
                ]
              }
            }
          }
        }
      }
    },
    "/resources/{id}/file": {
      "get": {
        "operationId": "resourceFile",
        "tags": [
          "Resources"
        ],
        "summary": "Stream original file bytes",
        "responses": {
          "200": {
            "description": "Original authenticated file bytes, not JSON.",
            "content": {
              "application/pdf": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "image/png": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "image/jpeg": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "text/plain": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            },
            "headers": {
              "Content-Disposition": {
                "schema": {
                  "type": "string"
                }
              }
            }
          },
          "206": {
            "description": "Partial file response for range requests.",
            "content": {
              "application/pdf": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "image/png": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "image/jpeg": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              },
              "text/plain": {
                "schema": {
                  "type": "string",
                  "format": "binary"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "download",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "1"
              ]
            },
            "description": "Set 1 for attachment Content-Disposition; omit for inline."
          }
        ],
        "description": "Approved: authenticated roles. Unapproved: Admin only, including when owner can view metadata. Same session cookie required."
      }
    },
    "/admin/resources": {
      "get": {
        "operationId": "moderationResources",
        "tags": [
          "Admin"
        ],
        "summary": "List resources for moderation/reports",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourcePage"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "q",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "maxLength": 120
            }
          },
          {
            "name": "subject",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "clo",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "type",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "pdf",
                "png",
                "jpeg",
                "txt"
              ]
            }
          },
          {
            "name": "category",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "notes",
                "past-paper",
                "code",
                "diagram",
                "other"
              ]
            }
          },
          {
            "name": "from",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC start day."
          },
          {
            "name": "to",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "format": "date"
            },
            "description": "Inclusive UTC end day."
          },
          {
            "name": "minRating",
            "in": "query",
            "required": false,
            "schema": {
              "type": "number",
              "minimum": 0,
              "maximum": 5
            }
          },
          {
            "name": "sort",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "newest",
                "oldest",
                "rating",
                "relevance"
              ]
            }
          },
          {
            "name": "page",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 10000,
              "default": 1
            }
          },
          {
            "name": "limit",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "maximum": 50,
              "default": 12
            }
          },
          {
            "name": "status",
            "in": "query",
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "pending",
                "approved",
                "rejected",
                "archived",
                "flagged"
              ]
            },
            "description": "Default pending; flagged selects unresolved reports across statuses."
          }
        ]
      }
    },
    "/admin/resources/{id}": {
      "patch": {
        "operationId": "reviewResource",
        "tags": [
          "Admin"
        ],
        "summary": "Approve or reject a pending resource",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "status": {
                    "type": "string",
                    "enum": [
                      "approved",
                      "rejected"
                    ]
                  },
                  "reason": {
                    "type": "string",
                    "minLength": 3,
                    "maxLength": 500,
                    "description": "Required when rejecting."
                  }
                },
                "required": [
                  "status"
                ]
              }
            }
          }
        },
        "x-required-role": "Admin"
      },
      "delete": {
        "operationId": "deleteResource",
        "tags": [
          "Admin"
        ],
        "summary": "Permanently delete resource/file/ratings/feedback",
        "responses": {
          "204": {
            "description": "Success. No response body."
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "x-required-role": "Admin"
      }
    },
    "/admin/resources/{id}/reports": {
      "get": {
        "operationId": "resourceReports",
        "tags": [
          "Admin"
        ],
        "summary": "Get latest 100 unresolved resource reports",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "reports": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/Report"
                      }
                    }
                  },
                  "required": [
                    "reports"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ]
      }
    },
    "/admin/resources/{id}/details": {
      "patch": {
        "operationId": "manageResource",
        "tags": [
          "Admin"
        ],
        "summary": "Correct tags, recommend, archive/restore, resolve reports",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResourceRecordResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "Returns raw subject/uploader ID strings, not a populated resource. Refetch detail for rendering/aggregates.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "subject": {
                    "type": "string",
                    "pattern": "^[a-fA-F0-9]{24}$",
                    "description": "MongoDB ObjectId string."
                  },
                  "clo": {
                    "type": "string",
                    "pattern": "^[a-fA-F0-9]{24}$",
                    "description": "MongoDB ObjectId string."
                  },
                  "recommended": {
                    "type": "boolean"
                  },
                  "status": {
                    "type": "string",
                    "enum": [
                      "archived",
                      "pending"
                    ]
                  },
                  "resolveReports": {
                    "type": "boolean"
                  }
                }
              }
            }
          }
        },
        "x-required-role": "Admin"
      }
    },
    "/admin/users": {
      "get": {
        "operationId": "users",
        "tags": [
          "Admin"
        ],
        "summary": "List accounts, fixed 20 per page",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserPage"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "page",
            "in": "query",
            "required": false,
            "schema": {
              "type": "integer",
              "minimum": 1,
              "default": 1
            }
          }
        ]
      }
    },
    "/admin/users/{id}/promote": {
      "patch": {
        "operationId": "promoteContributor",
        "tags": [
          "Admin"
        ],
        "summary": "Promote Viewer to Contributor",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "x-required-role": "Admin"
      }
    },
    "/admin/users/{id}/access": {
      "patch": {
        "operationId": "updateUserAccess",
        "tags": [
          "Admin"
        ],
        "summary": "Update role and/or suspension and revoke existing sessions",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UserResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "description": "At least one change required; cannot change own Admin access.",
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "role": {
                    "type": "string",
                    "enum": [
                      "Viewer",
                      "Contributor",
                      "Admin"
                    ]
                  },
                  "suspended": {
                    "type": "boolean"
                  }
                },
                "minProperties": 1
              }
            }
          }
        },
        "x-required-role": "Admin"
      }
    },
    "/admin/analytics": {
      "get": {
        "operationId": "analytics",
        "tags": [
          "Admin"
        ],
        "summary": "Read basic analytics; clients generate CSV themselves",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Analytics"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      }
    },
    "/admin/security-events": {
      "get": {
        "operationId": "securityEvents",
        "tags": [
          "Admin"
        ],
        "summary": "List latest 100 security events",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "events": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/SecurityEvent"
                      }
                    }
                  },
                  "required": [
                    "events"
                  ]
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        }
      }
    },
    "/admin/subjects": {
      "post": {
        "operationId": "createSubject",
        "tags": [
          "Admin"
        ],
        "summary": "Create a subject",
        "responses": {
          "201": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SubjectResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "code": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 20,
                    "pattern": "^[A-Za-z0-9 -]+$"
                  },
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 100
                  }
                },
                "required": [
                  "code",
                  "name"
                ]
              }
            }
          }
        },
        "x-required-role": "Admin"
      }
    },
    "/admin/subjects/{id}": {
      "put": {
        "operationId": "updateSubject",
        "tags": [
          "Admin"
        ],
        "summary": "Replace subject name/code",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SubjectResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "code": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 20,
                    "pattern": "^[A-Za-z0-9 -]+$"
                  },
                  "name": {
                    "type": "string",
                    "minLength": 2,
                    "maxLength": 100
                  }
                },
                "required": [
                  "code",
                  "name"
                ]
              }
            }
          }
        },
        "x-required-role": "Admin"
      },
      "delete": {
        "operationId": "deleteSubject",
        "tags": [
          "Admin"
        ],
        "summary": "Delete unused subject",
        "responses": {
          "204": {
            "description": "Success. No response body."
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "x-required-role": "Admin"
      }
    },
    "/admin/subjects/{id}/clos": {
      "post": {
        "operationId": "createClo",
        "tags": [
          "Admin"
        ],
        "summary": "Add embedded CLO to subject",
        "responses": {
          "201": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SubjectResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "code": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 20
                  },
                  "description": {
                    "type": "string",
                    "minLength": 3,
                    "maxLength": 300
                  }
                },
                "required": [
                  "code",
                  "description"
                ]
              }
            }
          }
        },
        "x-required-role": "Admin"
      }
    },
    "/admin/subjects/{id}/clos/{cloId}": {
      "put": {
        "operationId": "updateClo",
        "tags": [
          "Admin"
        ],
        "summary": "Edit embedded CLO",
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SubjectResponse"
                }
              }
            }
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "cloId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "code": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 20
                  },
                  "description": {
                    "type": "string",
                    "minLength": 3,
                    "maxLength": 300
                  }
                },
                "required": [
                  "code",
                  "description"
                ]
              }
            }
          }
        },
        "x-required-role": "Admin"
      },
      "delete": {
        "operationId": "deleteClo",
        "tags": [
          "Admin"
        ],
        "summary": "Delete unused embedded CLO",
        "responses": {
          "204": {
            "description": "Success. No response body."
          },
          "428": {
            "description": "Password confirmation required. POST /auth/reauthenticate, retain its cookie, then retry this operation once.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          },
          "429": {
            "description": "Request limit reached. Respect Retry-After seconds.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            },
            "headers": {
              "Retry-After": {
                "schema": {
                  "type": "string"
                },
                "description": "Seconds before retry."
              }
            }
          },
          "default": {
            "description": "Request rejected. See message; do not retry mutations blindly.",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/Error"
                }
              }
            }
          }
        },
        "parameters": [
          {
            "name": "id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          },
          {
            "name": "cloId",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[a-fA-F0-9]{24}$",
              "description": "MongoDB ObjectId string."
            }
          }
        ],
        "x-required-role": "Admin"
      }
    }
  },
  "components": {
    "securitySchemes": {
      "sessionCookie": {
        "type": "apiKey",
        "in": "cookie",
        "name": "examprep_session",
        "description": "HttpOnly session cookie issued by login/registration/confirmation. Preserve Set-Cookie with an OkHttp CookieJar. No bearer/refresh-token API."
      }
    },
    "schemas": {
      "Error": {
        "type": "object",
        "properties": {
          "message": {
            "type": "string"
          }
        },
        "required": [
          "message"
        ]
      },
      "Message": {
        "type": "object",
        "properties": {
          "message": {
            "type": "string"
          }
        },
        "required": [
          "message"
        ]
      },
      "User": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "name": {
            "type": "string"
          },
          "email": {
            "type": "string",
            "format": "email",
            "maxLength": 254
          },
          "role": {
            "type": "string",
            "enum": [
              "Viewer",
              "Contributor",
              "Admin"
            ]
          },
          "suspended": {
            "type": "boolean"
          },
          "emailVerified": {
            "type": "boolean"
          }
        },
        "required": [
          "id",
          "name",
          "email",
          "role",
          "suspended",
          "emailVerified"
        ]
      },
      "PersonRef": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "_id",
          "name"
        ]
      },
      "Clo": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "code": {
            "type": "string"
          },
          "description": {
            "type": "string"
          }
        },
        "required": [
          "_id",
          "code",
          "description"
        ]
      },
      "Subject": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "code": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "clos": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Clo"
            }
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "_id",
          "code",
          "name",
          "clos"
        ]
      },
      "UserResponse": {
        "type": "object",
        "properties": {
          "user": {
            "$ref": "#/components/schemas/User"
          }
        },
        "required": [
          "user"
        ]
      },
      "SubjectResponse": {
        "type": "object",
        "properties": {
          "subject": {
            "$ref": "#/components/schemas/Subject"
          }
        },
        "required": [
          "subject"
        ]
      },
      "RegistrationResponse": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/UserResponse"
          },
          {
            "type": "object",
            "properties": {
              "verificationRequired": {
                "type": "boolean",
                "enum": [
                  true
                ]
              },
              "message": {
                "type": "string"
              }
            },
            "required": [
              "verificationRequired",
              "message"
            ]
          }
        ]
      },
      "Notification": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "user": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "message": {
            "type": "string"
          },
          "resource": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "read": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "_id",
          "user",
          "message",
          "read"
        ]
      },
      "Report": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "resource": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "user": {
            "allOf": [
              {
                "$ref": "#/components/schemas/PersonRef"
              }
            ],
            "nullable": true
          },
          "kind": {
            "type": "string",
            "enum": [
              "inaccurate",
              "outdated"
            ]
          },
          "reason": {
            "type": "string"
          },
          "resolved": {
            "type": "boolean"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "_id",
          "resource",
          "kind",
          "reason",
          "resolved"
        ]
      },
      "SecurityEvent": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "actor": {
            "allOf": [
              {
                "$ref": "#/components/schemas/PersonRef"
              }
            ],
            "nullable": true
          },
          "action": {
            "type": "string"
          },
          "target": {
            "type": "string"
          },
          "outcome": {
            "type": "string",
            "enum": [
              "attempt",
              "allowed",
              "denied"
            ]
          },
          "status": {
            "type": "integer"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "_id",
          "action",
          "outcome",
          "createdAt"
        ]
      },
      "RatingHistoryEntry": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "user": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "resource": {
            "type": "object",
            "properties": {
              "_id": {
                "type": "string",
                "pattern": "^[a-fA-F0-9]{24}$",
                "description": "MongoDB ObjectId string."
              },
              "title": {
                "type": "string"
              }
            },
            "required": [
              "_id",
              "title"
            ]
          },
          "stars": {
            "type": "integer",
            "minimum": 1,
            "maximum": 5
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "_id",
          "resource",
          "stars"
        ]
      },
      "Profile": {
        "type": "object",
        "properties": {
          "user": {
            "$ref": "#/components/schemas/User"
          },
          "ratings": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/RatingHistoryEntry"
            }
          },
          "uploadCount": {
            "type": "integer",
            "minimum": 0
          }
        },
        "required": [
          "user",
          "ratings",
          "uploadCount"
        ]
      },
      "UserPage": {
        "type": "object",
        "properties": {
          "users": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/User"
            }
          },
          "total": {
            "type": "integer"
          },
          "page": {
            "type": "integer"
          },
          "pages": {
            "type": "integer"
          }
        },
        "required": [
          "users",
          "total",
          "page",
          "pages"
        ]
      },
      "ResourceRecord": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "category": {
            "type": "string",
            "enum": [
              "notes",
              "past-paper",
              "code",
              "diagram",
              "other"
            ]
          },
          "language": {
            "type": "string",
            "enum": [
              "plain",
              "cpp",
              "python",
              "latex"
            ]
          },
          "recommended": {
            "type": "boolean"
          },
          "clo": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "originalName": {
            "type": "string"
          },
          "mimeType": {
            "type": "string",
            "enum": [
              "application/pdf",
              "image/png",
              "image/jpeg",
              "text/plain"
            ]
          },
          "size": {
            "type": "integer",
            "format": "int64",
            "minimum": 1
          },
          "status": {
            "type": "string",
            "enum": [
              "pending",
              "approved",
              "rejected",
              "archived"
            ]
          },
          "rejectionReason": {
            "type": "string"
          },
          "reviewedBy": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "reviewedAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "subject": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "uploader": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          }
        },
        "required": [
          "_id",
          "title",
          "subject",
          "clo",
          "uploader",
          "originalName",
          "mimeType",
          "size",
          "status"
        ]
      },
      "Resource": {
        "type": "object",
        "properties": {
          "_id": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "title": {
            "type": "string"
          },
          "description": {
            "type": "string"
          },
          "category": {
            "type": "string",
            "enum": [
              "notes",
              "past-paper",
              "code",
              "diagram",
              "other"
            ]
          },
          "language": {
            "type": "string",
            "enum": [
              "plain",
              "cpp",
              "python",
              "latex"
            ]
          },
          "recommended": {
            "type": "boolean"
          },
          "clo": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "originalName": {
            "type": "string"
          },
          "mimeType": {
            "type": "string",
            "enum": [
              "application/pdf",
              "image/png",
              "image/jpeg",
              "text/plain"
            ]
          },
          "size": {
            "type": "integer",
            "format": "int64",
            "minimum": 1
          },
          "status": {
            "type": "string",
            "enum": [
              "pending",
              "approved",
              "rejected",
              "archived"
            ]
          },
          "rejectionReason": {
            "type": "string"
          },
          "reviewedBy": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "reviewedAt": {
            "type": "string",
            "format": "date-time"
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          },
          "subject": {
            "allOf": [
              {
                "$ref": "#/components/schemas/Subject"
              }
            ],
            "nullable": true
          },
          "uploader": {
            "allOf": [
              {
                "$ref": "#/components/schemas/PersonRef"
              }
            ],
            "nullable": true
          },
          "cloInfo": {
            "allOf": [
              {
                "$ref": "#/components/schemas/Clo"
              }
            ],
            "nullable": true
          },
          "averageRating": {
            "type": "number"
          },
          "ratingCount": {
            "type": "integer"
          },
          "myRating": {
            "type": "integer",
            "minimum": 0,
            "maximum": 5
          },
          "myFeedback": {
            "type": "string",
            "enum": [
              "",
              "helpful",
              "inaccurate",
              "outdated"
            ]
          },
          "helpfulCount": {
            "type": "integer"
          }
        },
        "required": [
          "_id",
          "title",
          "status",
          "averageRating",
          "ratingCount",
          "myRating"
        ]
      },
      "ResourceResponse": {
        "type": "object",
        "properties": {
          "resource": {
            "$ref": "#/components/schemas/Resource"
          }
        },
        "required": [
          "resource"
        ]
      },
      "ResourceRecordResponse": {
        "type": "object",
        "properties": {
          "resource": {
            "$ref": "#/components/schemas/ResourceRecord"
          }
        },
        "required": [
          "resource"
        ]
      },
      "ResourcePage": {
        "type": "object",
        "properties": {
          "resources": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Resource"
            }
          },
          "total": {
            "type": "integer"
          },
          "page": {
            "type": "integer"
          },
          "pages": {
            "type": "integer"
          }
        },
        "required": [
          "resources",
          "total",
          "page",
          "pages"
        ]
      },
      "Analytics": {
        "type": "object",
        "properties": {
          "resources": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "_id": {
                  "type": "string",
                  "enum": [
                    "pending",
                    "approved",
                    "rejected",
                    "archived"
                  ]
                },
                "count": {
                  "type": "integer"
                }
              },
              "required": [
                "_id",
                "count"
              ]
            }
          },
          "users": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "_id": {
                  "type": "string",
                  "enum": [
                    "Viewer",
                    "Contributor",
                    "Admin"
                  ]
                },
                "count": {
                  "type": "integer"
                }
              },
              "required": [
                "_id",
                "count"
              ]
            }
          },
          "bySubject": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "_id": {
                  "type": "string",
                  "pattern": "^[a-fA-F0-9]{24}$",
                  "description": "MongoDB ObjectId string."
                },
                "name": {
                  "type": "string"
                },
                "count": {
                  "type": "integer"
                }
              },
              "required": [
                "_id",
                "count"
              ]
            }
          },
          "topRated": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "_id": {
                  "type": "string",
                  "pattern": "^[a-fA-F0-9]{24}$",
                  "description": "MongoDB ObjectId string."
                },
                "title": {
                  "type": "string"
                },
                "clo": {
                  "type": "string",
                  "pattern": "^[a-fA-F0-9]{24}$",
                  "description": "MongoDB ObjectId string."
                },
                "average": {
                  "type": "number"
                },
                "count": {
                  "type": "integer"
                }
              },
              "required": [
                "_id",
                "title",
                "clo",
                "average",
                "count"
              ]
            }
          },
          "unresolvedReports": {
            "type": "integer"
          },
          "enabledAccounts": {
            "type": "integer"
          }
        },
        "required": [
          "resources",
          "users",
          "bySubject",
          "topRated",
          "unresolvedReports",
          "enabledAccounts"
        ]
      },
      "Upload": {
        "type": "object",
        "properties": {
          "title": {
            "type": "string",
            "minLength": 3,
            "maxLength": 150
          },
          "description": {
            "type": "string",
            "maxLength": 2000
          },
          "subject": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "clo": {
            "type": "string",
            "pattern": "^[a-fA-F0-9]{24}$",
            "description": "MongoDB ObjectId string."
          },
          "category": {
            "type": "string",
            "enum": [
              "notes",
              "past-paper",
              "code",
              "diagram",
              "other"
            ]
          },
          "language": {
            "type": "string",
            "enum": [
              "plain",
              "cpp",
              "python",
              "latex"
            ]
          },
          "file": {
            "type": "string",
            "format": "binary",
            "description": "One PDF, PNG, JPEG or UTF-8 TXT; matching filename/MIME/content; at most 26214400 bytes."
          }
        },
        "required": [
          "title",
          "subject",
          "clo",
          "file"
        ]
      }
    }
  }
}
```
