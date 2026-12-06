# 🛠️ First-Time Setup, Demo Mode & Teacher Workflows

This guide explains how **School Marks System (Version 2)** initializes a new school through the web UI, how optional register tabs work in Google Sheets, how teachers enter and update marks, and how the isolated **Demo Mode** lets reviewers test everything safely.

---

## 1. Google Sheets Structure & Optional Register Tabs

The Google Apps Script backend (`Code.js`) supports four grade-range register tabs defined in `REGISTER_CONFIG`:

| Register Sheet Tab Name | Supported Grades | Required? |
|---|---|---|
| `Grade 01 to 05` | `Grade 01` – `Grade 05` | Optional |
| `Grade 06 to 09` | `Grade 06` – `Grade 09` | Optional |
| `Grade 10 to 11` | `Grade 10` – `Grade 11` | Optional |
| `Grade 12 to 13` | `Grade 12` – `Grade 13` | Optional |

### How Optional Tabs Work (`readAllRegisters_`)
- At least **one** configured register tab must exist in the spreadsheet.
- Any grade-range tab that your school does not use (for example, `Grade 01 to 05` in a secondary-only school) is safely skipped when `readAllRegisters_()` scans `REGISTER_CONFIG`.
- Each active register tab uses the **two-row header format**:
  - **Row 1:** Main headings (`Student ID`, `Student Name`, `Grade`, followed by subject names or stream/option group headers).
  - **Row 2:** Subject or option headings (for example, `Hinduism`, `RC`, `NonRC`, `Music`, `Dance`, `Geography`). Leave blank if Row 1 already names the subject.
  - **Row 3 onward:** One student per row, with `Yes` or `No` in each subject column.
- **Cross-register validation:** `readAllRegisters_()` verifies that every student's `Grade` belongs to that tab's configured range and rejects duplicate `Student ID` values across tabs.

### Operational Data Sheets (Auto-Created)
- `Marks_Entries` — Stores Term Examination marks (`AcademicYear`, `Grade`, `Term`, `StudentID`, `StudentName`, `SubjectGroup`, `SubjectOption`, `Marks`, `UpdatedAt`, `SubmittedBy`).
- `SBA_Entries` — Stores School-Based Assessment (SBA) marks with the same column schema.
- `Marks_Audit` — Non-blocking accountability log recording every `CREATE` and `UPDATE` mark change.
- `Staff_Access`, `Teacher_Assignments`, `Account_Audit` — Managed by `Auth.js` and `AccountManagement.js`.

---

## 2. First-Time School & Administrator Setup via UI

When the web application is deployed to Google Apps Script and opened for the first time, no manual Script Editor bootstrap is required to create the first administrator:

1. **Single-Round-Trip Check (`bootstrapApp`):** On page load, `index.html` calls `bootstrapApp(savedToken, defaultYear, defaultTerm)` in `AccessAPI.js`.
2. **First-Run Detection (`getFirstRunStatus` / `authGetFirstRunStatus_`):**
   - `Auth.js` checks `PropertiesService.getScriptProperties()` and `Staff_Access` under `LockService.getScriptLock()`.
   - If no active `ADMIN` account exists yet, `needsAdminSetup: true` is returned and the UI renders `#firstAdminForm` (**Initialize School & First Admin**).
3. **Initializing School Branding & Admin (`createFirstAdmin`):**
   - The setup form collects:
     - **School name** (2–120 characters)
     - **Default academic year** (2020–2100)
     - **School logo** (optional PNG/JPEG/WEBP/GIF uploaded via browser)
     - **Administrator full name**, **username**, optional **email**, and **password** (14–256 characters)
   - Once submitted:
     - `authCreateFirstAdmin_()` creates the `ADMIN` account with a per-account random salt and salted SHA-256 hash + server `AUTH_PEPPER`.
     - `saveSchoolBrandingInternal_()` stores `SCHOOL_NAME` and `SCHOOL_ACADEMIC_YEAR` in `ScriptProperties`, and splits the logo data URL into `8,000`-character chunks (`SCHOOL_LOGO_CHUNK_0`, `SCHOOL_LOGO_CHUNK_1`, etc., up to 32,000 chars total).
     - `BOOTSTRAP_ADMIN` is recorded in `Account_Audit`.
4. **Permanent Setup Lock:** As soon as one administrator exists, `authHasAdmin_()` returns `true` and `authCreateFirstAdmin_()` throws `'Initial administrator already exists. Please sign in.'`, permanently locking the setup endpoint against re-initialization.

---

## 3. School Name, Logo & Academic Year Branding

Administrators can update school branding anytime from **Manage Teachers → School Branding & Academic Year**:

- **Client-Side Image Compression (`compressLogoImageFile`):** Uploaded logos (PNG, JPEG, WEBP, or GIF) are resized inside an HTML `<canvas>` to fit within `160×160 px` on a white background and compressed as JPEG (`0.84` → `0.70` → `0.55` quality) until `<= 32 KB` (`32,000` characters) so they safely fit Apps Script `ScriptProperties` limits.
- **Immediate UI & Report Propagation (`applySchoolBranding`):** Saving calls `updateSchoolSettings(settings, token)`, clears client cache (`dashboardCache.clear()`), and immediately updates:
  - Browser `<title>` and Apps Script `doGet()` page title
  - Portal header logo, school name, and subtitle
  - Sign-in screen branding (`authGateSchoolLogo`, `authGateSchoolTitle`)
  - Default academic year inputs across Marks Entry and Analysis views
  - All `.print-report-header` blocks for A4 portrait printing
  - Client-generated A4 portrait PDF headers (`exportPdf`) and server-generated Google Docs PDF exports (`ReportExport.js`)

---

## 4. Isolated Demo Mode (`/docs`)

The `/docs` directory provides a safe, standalone **Demo Mode** (`docs/index.html`, `docs/demo-data.js`, `docs/demo-storage.js`, `docs/demo-api.js`) designed for GitHub Pages and local browser evaluation.

### Why Demo Mode Is Safe
- **Zero Google Sheets Access:** `docs/demo-api.js` does not load or call any Google Apps Script backend. It replaces `window.google.script.run` in the browser with an in-memory `Proxy` backed by `DemoStorage`.
- **Isolated Browser Storage:** All demo edits, branding changes, teacher assignments, and audit logs stay in the visitor's own browser under `localStorage` key `school_marks_demo_v2_final` and `sessionStorage` key `school_marks_demo_session`.
- **No Production Auth Bypass:** Production endpoints in `AccessAPI.js` and `Auth.js` remain strictly protected by server-side `authRequire_()` tokens, `AUTH_PEPPER`, and `LockService`. Demo tokens (`demo-demo_admin`, `demo-demo_teacher`) are only recognized by `docs/demo-api.js` in the static demo site.
- **Fictional Dataset Only:** `docs/demo-data.js` deterministically generates **156 fictional students** (`DEMO-01-001` to `DEMO-13-012`, 12 per grade across Grades 01–13) across `Maths`, `Science`, `Tamil`, and `English`, including realistic `ABSENT` and pending entries for both Term Exam and SBA marks.

### Demo Credentials & Quick-Explore Actions
On the Demo sign-in screen, reviewers can either click **Explore as Demo Admin** / **Explore as Demo Teacher** immediately or sign in manually:

| Role | Username | Password | Scope |
|---|---|---|---|
| **Administrator** | `demo_admin` | `Admin@Demo2026` | All 13 grades, all 4 subjects, School Branding & Academic Year, Teacher Assignments, all 8 Reports, A4 Portrait Print Preview, PDF Downloads, Audit Log |
| **Teacher** | `demo_teacher` | `Teacher@Demo2026` | Scoped by default to `Grade 06`, `Grade 07`, `Grade 10`, `Grade 12` and subjects `Maths`, `Science` (editable by Demo Admin) |

### Additional Demo Controls
- **Preview First-Time Setup:** Click **Preview First-Time Setup** on the demo login card to test the First-Time School & Admin Setup wizard (`createFirstAdmin`) safely in-browser using a fictional crest logo and custom school name.
- **Use Sample Crest:** Inside **Manage Teachers → School Branding & Academic Year (Demo Preview)**, click **Use Sample Crest** to generate a crisp fictional crest PNG via `<canvas>` and preview it across the header and A4 portrait printouts.
- **Reset demo:** Click **Reset demo** in the top header at any time to clear `localStorage` and restore the clean initial dataset.

---

## 5. Teacher Marks-Entry Workflows

1. **Sign In & Temporary Password Rotation:**
   - New teachers created by an administrator (`adminCreateTeacher`) receive a one-time generated temporary password (`mustChangePassword: true`).
   - On first sign-in in production, `#passwordGate` requires setting a new password (14–256 characters), rotating credentials and invalidating earlier sessions.
2. **Assigned Scope Filtering (`assertTeacherAssignment_`):**
   - Teachers only see their assigned grades and subjects in the UI dropdowns, and every server endpoint (`getStudents`, `getSubjectMarksForEntry`, `saveMarks`, `saveSBAMarks`, `getSubmissionStatus`) re-validates scope server-side.
3. **Selecting Class, Assessment Type & Subject:**
   - Choose **Grade**, **Academic Year**, **Term** (`Term 1`, `Term 2`, `Term 3`), **Assessment Type** (`Term Exam` or `SBA`), and **Subject**.
   - Click **Load Students** (`getSubjectMarksForEntry`) to view previously saved marks, `ABSENT` entries, and `PENDING` students together.
4. **Entering, Validating & Directly Updating Marks:**
   - Enter numeric marks (`0`–`100`, decimals allowed) or `ABSENT` (also accepts `AB` or the quick `AB` button).
   - Blank inputs are skipped without overwriting existing marks.
   - Teachers can update previously saved marks directly; unsaved-edit guards prompt before navigating away (`hasUnsavedEntryEdits()`).
   - Server-side `saveAssessmentMarksInternal_` validates every student's enrollment in the register, rejects duplicate IDs in the batch, checks `0–100` / `ABSENT`, writes `Marks_Entries` or `SBA_Entries`, bumps `DATA` cache version, and appends a non-blocking record to `Marks_Audit`.