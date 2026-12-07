# Demonstration and presentation guide

## Before presenting

1. Run `npm run dev`, then open `http://localhost:5173`.
2. Use `npm run seed` if sample data is missing. Seeding preserves existing accounts and decisions.
3. The demo Admin, Contributor and Viewer addresses are in README. Their initial password is `ExamPrep123!`; changed passwords are preserved by seed.
4. For a fresh computer use README setup instructions. Keep domain restrictions and mandatory verification disabled for an offline demo unless you plan to demonstrate local email previews.

Admin changes prompt for a password confirmation every 10 minutes. Logout revokes all existing sessions for that account. Request/upload limits apply; see SECURITY.md.

## Suggested demonstration sequence

1. **Viewer:** Sign in, search by keyword, select subject/CLO, category and format, then adjust rating/date filters and sort order. Open an approved file, preview/download it, and submit a rating.
2. **Roles:** Register a new Viewer. Sign in as Admin and promote that account under Administration → People. Explain that one login looks up the account's database role.
3. **Technical content:** As Contributor, upload a TXT containing `print("hello")`, choose Code snippet and Python. Choose subject/CLO and submit. As Admin, preview and approve it. As Viewer, confirm highlighted code. For a formula use a TXT containing `E = mc^2` and choose LaTeX formula.
4. **Revision:** Upload another file, reject it with useful feedback as Admin, revise/resubmit as its owner, then approve it. Show its notification and status history through the current status/feedback displays.
5. **Peer review:** Report an approved resource as inaccurate with a reason. As Admin, select Flagged reports, expand Manage resource and reports, inspect the reason, then resolve it. Show recommendation, tag correction and archive. Restore returns to pending review.
6. **Analytics:** Open Administration → Analytics. Explain status counts, enabled accounts and uploads by subject; download CSV. These are database totals, not a measurement of live concurrent users.
7. **Account controls:** Demonstrate a profile-name update and notification mark-read. Show the role selector and suspend/restore for a disposable account. Explain that access changes invalidate old sessions; the current admin cannot modify their own access.
8. **Recovery:** Sign out and use Forgot password. In local preview mode read the newest JSON in `server/.mail-preview/`, open the link in its `text` field, and set a new password. SMTP uses the same flow once configured. Never show actual provider passwords in a presentation.

## Presentation outline

Open `presentation.html` for the prepared eight-slide deck. Arrow keys/buttons navigate; the print layout supports saving as a landscape PDF. Review names, academic formatting and final claims before submitting.

1. **Problem:** Study materials scattered across chats/drives and difficult to map to learning outcomes.
2. **Solution:** One resource library with CLO structure, faculty moderation and peer feedback.
3. **Actors:** Viewer, Contributor, Admin; server-enforced permissions and promotion workflow.
4. **Architecture:** React/Bootstrap → Express → MongoDB/private files; SMTP and local technical rendering. Use diagrams from IMPLEMENTATION.md.
5. **Implemented modules:** Upload, discovery, rendering, peer validation, moderation, analytics, accounts and notifications.
6. **Quality evidence:** Executed API/browser checks, negative permissions tests, file validation, single-use account tokens. Quote the current CHECKS.md rather than assuming performance targets.
7. **Demonstration:** Follow the sequence above with disposable test content.
8. **Limitations and future work:** Live hosting/SMTP acceptance, load/uptime evidence, advanced analytics, document-content search and optional AI summaries.

## Submission contents

- Source package generated with `npm run package:submission`.
- README, CHECKS, implementation report and this demonstration guide.
- Original report remains as a historical proposal; update your university-formatted final report using IMPLEMENTATION.md.
- Browser screenshots live in `.test-artifacts/`; choose screenshots for your own report/slides. The source package excludes generated screenshots, dependencies, environment secrets, uploaded files and database data.
- Final slide/PDF formatting and instructor-specific cover pages/signatures require your review. This guide supplies presentation content, not a claimed final university submission.
