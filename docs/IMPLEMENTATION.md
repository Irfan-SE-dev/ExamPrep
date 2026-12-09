# ExamPrep implementation report

Prepared: 2 November 2026. This describes the delivered application. The original proposal remains in `project-report.txt` as a historical requirements source.

## Purpose and implemented stack

ExamPrep provides an authenticated study-resource library organised by subject and Course Learning Outcome (CLO). Contributors submit files, faculty review them, and students discover, download, rate, and report resources.

The implementation uses React, React Router, Bootstrap, Express, Mongoose/MongoDB, bcrypt, and signed JWT session cookies. Highlight.js renders C++ and Python; KaTeX renders formulae. Nodemailer supports SMTP account messages. PostgreSQL and Tailwind in the original proposal were replaced by MongoDB and Bootstrap.

## Delivered functional requirements

| Requirement | Implementation |
| --- | --- |
| FR-01 Identity | Register, login, logout, optional allowed email domains, verification, reset/change password. Verification enforcement is configurable. |
| FR-02 Permissions | Viewer, Contributor, and Admin checked on the server. New public accounts are Viewers; admins grant roles. |
| FR-03 Upload | PDF, PNG/JPEG and UTF-8 TXT, validated on the server, maximum 25 MiB. Resource categories: notes, past papers, code, diagrams, other. |
| FR-04 CLO tagging | Required subject and a CLO belonging to that subject; admins manage taxonomy and correct resource tags. |
| FR-05 Discovery | Title/description keyword matching; subject, CLO, format, category, inclusive UTC upload dates, minimum average rating. Newest, oldest, highest-rated, and basic relevance ordering. |
| FR-06 Rendering | Syntax-highlighted C++/Python and LaTeX formula previews from TXT. Preview mode is selected during upload and can be changed while viewing. PDF/image previews remain available. |
| FR-07 Peer validation | Updateable 1–5 star ratings and one updateable helpful/inaccurate/outdated feedback entry per user/resource. Highest-rated sort uses average stars. |
| FR-08 Reports | Inaccurate/outdated feedback enters the faculty report queue immediately; admins inspect reasons and resolve reports. |
| FR-09 Moderation | Approve/reject pending submissions with feedback; recommend, archive, restore to pending, correct tags, permanently delete resources and their files/ratings/feedback. |
| FR-10 Download | Authenticated downloads of original approved files. Faculty can inspect unapproved files. |
| FR-11 Notifications | In-app notifications for moderation changes, ratings, feedback, resource removal, and access updates; owner-only inbox and mark-read. |
| FR-12 AI | Optional future feature; not implemented. |
| FR-13 Analytics | Counts by resource status and account role, enabled accounts, unresolved reports, uploads per subject, top-rated resources, subject bars and CSV export. |
| FR-14 Profile | Edit display name, view upload count and latest 100 ratings on approved resources, change password, verify email. Email changes are intentionally not exposed. |

Admin changes require a current-password confirmation valid for 10 minutes. Administration > Security displays recent security events. See SECURITY.md for the exact controls, limits and remaining assessment.

Admin access management supports promotion/demotion, granting Admin, suspension and restoration. Admins cannot alter their own access through this screen. Sensitive access changes invalidate existing sessions. The original Make Contributor shortcut remains available and takes effect for the existing session.

## Architecture

The server uses a lightweight MVC and service-layer structure: Mongoose schemas are the models, Express endpoint handlers are controllers, and `services/` contains reusable operations such as account email/token handling. Registration and login handlers are separated into `controllers/session-controller.js`. The older account, resource, and admin modules still combine route declarations with some controller logic, so the server is not yet a fully separated MVC implementation.

```mermaid
flowchart LR
  Browser[React interface] -->|JSON and multipart; session cookie| API[Express API]
  API --> Auth[Authentication and role checks]
  API --> DB[(MongoDB)]
  API --> Files[Private upload directory]
  API --> Email[SMTP or local email preview]
  Browser --> Render[Highlight.js and KaTeX]
```

```mermaid
erDiagram
  USER ||--o{ RESOURCE : uploads
  SUBJECT ||--o{ RESOURCE : categorises
  SUBJECT ||--o{ CLO : contains
  CLO ||--o{ RESOURCE : tags
  USER ||--o{ RATING : submits
  RESOURCE ||--o{ RATING : receives
  USER ||--o{ FEEDBACK : submits
  RESOURCE ||--o{ FEEDBACK : receives
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ ACCOUNT_TOKEN : requests
```

CLOs are embedded subdocuments within a Subject. Resource.clo stores that embedded identifier. Ratings and feedback each have a unique compound user/resource index. Notifications reference their recipient and optionally a resource. Account tokens store SHA-256 hashes and expiry timestamps, with an expiry index for cleanup.

```mermaid
sequenceDiagram
  actor Contributor
  participant API
  participant Faculty
  participant Viewer
  Contributor->>API: Upload resource and subject/CLO
  API-->>Contributor: Pending submission
  Faculty->>API: Preview, then approve or reject
  API-->>Contributor: In-app notification and review status
  Viewer->>API: Search approved library
  API-->>Viewer: Matching approved resources
  Viewer->>API: Download, rate, or report
  API-->>Faculty: Unresolved report in review queue
```

## Security and lifecycle

- Password hashes are excluded from normal queries. JWTs are in HttpOnly, SameSite cookies; production enables Secure cookies. Authentication reloads the account and checks suspension/session version on each protected request.
- Profile/registration handlers allowlist writable fields. Role escalation is restricted to admin endpoints. Logout, reset and access changes revoke old sessions; logout signs out all devices.
- Account links use random 256-bit tokens, hashed in MongoDB, explicitly checked for expiry and consumed once. Reset expires in 30 minutes; verification in 24 hours. The link token is in the URL fragment.
- Files are private and delivered through permission checks. Names on disk are generated. MIME/content, extension and size checks apply. Archive hides files from students; restore returns a file to pending review.
- React escapes ordinary text. Code highlighting escapes source; KaTeX disables trusted HTML commands. Rendering length/expansion limits reduce expensive previews.
- Signup/login/account-token requests share a rate limit. Existing origin checks protect browser mutations. Local email previews are outside public file delivery and excluded from source packages.

## Important implementation boundaries

- Code/formula sources are uploaded as `.txt`; `.cpp`, `.py`, and `.tex` uploads are not accepted. LaTeX preview expects a formula without dollar delimiters, not an entire LaTeX document. Large or invalid formatted previews fall back to plain text.
- Keyword search is case-insensitive title/description matching. Relevance places title matches ahead of description-only matches, then faculty recommendations; this is not a full-text ranking engine or document-content search.
- Feedback is a single current classification per user/resource. A report is queued immediately instead of waiting for a threshold. Identical replay does not reopen resolved reports, and interaction notifications have a cooldown. Resolving a report does not remove or hide the resource; archive is a separate action.
- Notifications are in-app and load on navigation/refresh; there is no push/WebSocket delivery. Inbox and rating history show the latest 100 entries. Email is used for account links, not every activity notification.
- Analytics show enabled accounts, not measured active sessions. Reporting trends over time and dedicated per-CLO analytics charts remain outside this basic analytics implementation.
- Existing documents need no destructive migration; schema defaults apply when loaded and uncategorised older resources match the Notes filter. Existing accounts remain unverified until verified.

## Verification and remaining acceptance work

See `CHECKS.md` for the latest executed checks. Integration and browser tests use isolated databases and temporary files, not the normal project database. They verify behavior rather than the proposal's performance targets.

Deployment, live SMTP delivery, institution-approved domain configuration, full cross-browser/device testing, backup restoration, accessibility review, load testing at 200 concurrent users, 5,000-user capacity, 99.5% uptime, checksum-based retrieval integrity, and institutional access-log compliance have not been certified. AI summaries remain optional. These distinctions should be stated in the final presentation instead of claiming every original non-functional requirement is proven.
