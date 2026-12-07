# ExamPrep - Collaborative Knowledge Base

A React, Express, and MongoDB application for sharing faculty-reviewed study resources by subject and Course Learning Outcome (CLO).

## Start on this computer

Your installed MongoDB Windows service is running. You do not need a separate database terminal.

```powershell
npm run dev
```

Open http://localhost:5173. The API runs at http://localhost:5000.
Stop the app with Ctrl+C; MongoDB continues running as a Windows service.

If you are setting up a fresh copy, use Node.js 22.12+ or 24 LTS, install MongoDB, and run:

```powershell
npm ci
npm ci --prefix server
npm ci --prefix client
npm run setup
npm run seed
npm run dev
```

Use `npm.cmd` if PowerShell blocks `npm.ps1`. Setup preserves existing `.env` files and generates a random session secret for new installations.

## Demo accounts

All three demo accounts initially use `ExamPrep123!`.

| Role | Email |
| --- | --- |
| Admin | admin@examprep.test |
| Contributor | contributor@examprep.test |
| Viewer | viewer@examprep.test |

The seed creates three subjects, six CLOs, and six resources: four approved, one pending, and one rejected. Running `npm run seed` again preserves existing passwords, roles, resources, ratings, and review decisions.

## Core functionality

- Register and sign in using cookie sessions. Public registration always creates a Viewer.
- Browse approved resources; search titles/descriptions and filter by subject, CLO, and PDF/PNG/JPEG/TXT format.
- Preview and download original files. Each student can submit or update one 1-5 star rating per approved resource.
- Contributors can upload files up to 25 MiB and track submissions and feedback under My uploads.
- Owners can open a rejected submission, choose Revise and resubmit, edit its details, and upload a corrected file. It returns to pending review and remains private until approved again.
- Admins can preview pending files, approve or reject with feedback, manage subjects/CLOs, and promote Viewers to Contributors.
- Uploads include categories and TXT rendering modes for C++, Python, and LaTeX formulae. The viewer can switch text preview modes.
- Discovery includes category/date/minimum-rating filters and newest/oldest/rating/basic relevance sorting.
- Students can mark resources helpful or report inaccurate/outdated content. Admins inspect and resolve reports, correct tags, recommend, archive/restore, or delete resources.
- Administration includes basic analytics with CSV export and role/suspension controls. Access changes revoke existing sessions; admins cannot change their own access.
- Account & updates includes profile editing, password changes, rating history, and in-app notifications. Verification and password recovery support local email previews or configured SMTP.
- Backend checks enforce permissions, validate files, and prevent duplicate ratings and stale moderation/resubmission requests.

Try the complete workflow: register a Viewer, promote them from Administration > People, upload as that Contributor, reject as Admin, correct and resubmit as Contributor, then approve as Admin. The approved file appears in the student library.

## Database and files

`server/.env` defaults to `MONGODB_URI=mongodb://127.0.0.1:27017/examprep`.
Keep database credentials and `JWT_SECRET` in the server environment only.
Private uploaded files are stored in `server/uploads/`; back them up together with the MongoDB database.

`npm run db:local` is an optional fallback for computers without a running local MongoDB service. It reuses an existing service when available; otherwise it starts a downloaded MongoDB process with persistent data in `server/.local-mongodb/`. The initial download requires internet access. Leave its terminal open when it starts its own process.

The earlier local database directory has been retained because it may contain data. The cached binary is retained for isolated tests and the fallback launcher. Dependencies and lockfiles are required; do not remove them as project clutter.

## Checks

```powershell
npm test
npm run build
npm run test:browser
```

API tests use a separate real MongoDB process and temporary uploads. They cover authentication, permissions, search and filtering, moderation, ratings, file validation and size limits, subjects/CLOs, promotion, resubmission ownership and concurrency, file replacement, repeatable seeding, and persistence.

Browser checks use installed Chrome, the built frontend, a separate database, and temporary uploads. They exercise registration, promotion, taxonomy creation, upload, rejection, correction/resubmission, approval, format filtering, preview, download, ratings, PDF delivery, and mobile layout. Set `BROWSER_PATH` if Chrome is installed elsewhere. Screenshots are generated in `.test-artifacts/` and can be deleted.

Tests do not change the normal `examprep` database. API tests can optionally use an explicitly disposable database:

```powershell
$env:TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/examprep_test_local'
npm test
Remove-Item Env:\TEST_MONGODB_URI
```

That named test database is dropped afterward. Names must begin with `examprep_test`.

## Serve the built app locally

```powershell
npm run build
```

Set `CLIENT_ORIGIN=http://localhost:5000` in `server/.env`, then run `npm start` and open http://localhost:5000. For Vite development, restore `CLIENT_ORIGIN=http://localhost:5173` and run `npm run dev`.

## Layout

- `client/src/`: React pages, shared components, styles, and API client.
- `server/src/`: Express API, authentication, MongoDB models, file handling, and demo seed.
- `server/scripts/`: environment setup and optional local MongoDB launcher.
- `server/test/`: API integration tests, browser checks, and sample images.
- `server/uploads/`: private uploaded files; excluded from version control.
- `docs/project-report.txt`: preserved requirements report extracted from the original PDF.

## API additions

- `GET /api/resources?type=pdf`: combines format with `q`, `subject`, `clo`, and `page` filters. Supported types: `pdf`, `png`, `jpeg`, `txt`.
- `PUT /api/resources/:id/resubmit`: authenticated owner of a rejected submission only; multipart fields `title`, `description`, `subject`, `clo`, and a corrected `file`. Replaces the previous file and returns the submission to pending review.

## Troubleshooting and scope

- If MongoDB is unavailable, start its Windows service or check `MONGODB_URI`.
- For empty library results, run `npm run seed`; only approved submissions appear.
- Browse using `localhost` consistently. Origin errors usually mean `CLIENT_ORIGIN` does not match the browser address; restart the API after changing `.env`.
- For occupied ports, stop the previous app instance before restarting. Default ports are 5000 and 5173.
- If PDF embedding is unavailable in your browser, use the new-tab link or Download.

AI summaries, document-content search, push notifications, activity trends, and advanced per-CLO analytics remain future features. File format validation is not malware scanning. Production hosting requires HTTPS, secure configuration, and persistent database/file backups.

## Final project materials

- [Android Studio handoff](docs/ANDROID-HANDOFF.md): native Android setup, networking, roles, complete API inventory, screen plan and acceptance checklist.
- [Android API contract](docs/android-openapi.json) and [integration starter snippets](docs/android-starter/README.md): 40 explicit API operations and Kotlin/cookie/network-configuration examples. These do not constitute a compiled Android app.

- [Implementation report and diagrams](docs/IMPLEMENTATION.md): delivered features, stack changes, and acceptance limits.
- [Demo and presentation guide](docs/DEMO.md): walkthrough and slide outline.
- [Presentation PDF](docs/ExamPrep-Presentation.pdf) and [interactive slides](docs/presentation.html): prepared eight-slide deck.
- [Email, deployment and backup guide](docs/OPERATIONS.md): exact environment settings and operating steps.
- [Security controls and remaining assessment](docs/SECURITY.md): logout revocation, Admin confirmation, audit events, request limits and upload quotas.
- `npm run package:submission`: creates a dated source folder and ZIP on Windows under `submission/`, excluding live secrets, files, database data, dependencies and email previews.

Email defaults to local preview mode. Use Forgot password or Resend verification, then open the account link from the newest JSON in `server/.mail-preview/`. This directory is private and never served by the app. Set `MAIL_MODE=smtp` with your provider's settings for real delivery. Domain restrictions and mandatory verification are opt-in; consult the operations guide before enabling them for existing accounts.
