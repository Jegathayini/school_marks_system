# 📊 Reports, A4 Portrait Printing & System Architecture

This document details all reporting modules, A4 portrait print and PDF generation pipelines, multi-tier caching optimizations, and server-side security boundaries in **School Marks System (Version 2)**.

---

## 1. Academic Reports & Calculation Rules

All analysis and reporting endpoints require an authenticated `ADMIN` session (`authRequire_(token, 'ADMIN')`).

| Report / View | Backend Module | Key Rules & Outputs |
|---|---|---|
| **Subject-wise Analysis** | `Analysis.js`, `Dashboard.js` | Per-subject enrollment, entered/absent/pending counts, average, highest, lowest, and student totals/averages. Loaded together with submission status via `getDashboardData()`. |
| **Students Scoring Below 40** | Client filter over `getAnalysis` | Lists only numeric Term Exam marks strictly below `40`. Excludes `ABSENT` and pending marks; filterable by single subject or `ALL`. |
| **Exam Marks Distribution** | Client aggregation over `getAnalysis` | Buckets numeric exam marks into ranges (`0–19`, `20–39`, `40–59`, `60–74`, `75–100`) and reports `ABSENT` and pending counts separately. |
| **Term-wise Comparison** | `TermComparison.js` | Compares `Term 1`, `Term 2`, and `Term 3` completion percentages, class averages, and per-subject averages. Incomplete terms are clearly flagged rather than treated as zero. |
| **Annual Top Performers** | `AnnualTopPerformers.js` | Computes three-term annual averages per subject (`Grade` or `ALL` grades). Requires all three terms complete for a subject; ties share the same rank (e.g., `1, 1, 3`). |
| **SBA Assessment Reports** | `SBAReports.js` | Displays `SBA_Entries` separately from Term Examination marks, showing `RECORDED`, `ABSENT`, and `PENDING` status per student and subject. |
| **Individual Student Report** | `StudentReport.js` | Combines Term 1–3 marks, subject totals, averages, term ranks, progress chart, and finalized annual average. Optimized via `getStudentReportWithAnalyses()`. |
| **Marks Edit Audit Log** | `Code.js` (`getMarksAuditLogInternal_`) | Displays timestamped `CREATE` / `UPDATE` records from `Marks_Audit` with staff username, role, assessment type (`EXAM`/`SBA`), old mark, and new mark. |

### `ABSENT` vs. Pending Marks
- **`ABSENT` (or `AB`):** Counts as `0` in subject averages, student totals, and term/annual averages, and counts toward completion.
- **Pending (not recorded):** Excluded from numeric averages; leaves a student's term average and rank incomplete (`Pending`) until all enrolled subjects have recorded marks or `ABSENT`.

---

## 2. A4 Portrait Report Printing & PDF Generation

Version 2 standardizes both browser printing and downloadable PDF reports on **A4 Portrait (`210 mm × 297 mm` / `595.28 × 841.89 pt`)** with official school branding.

### A. Browser A4 Portrait Print Layout (`@media print`)
- **Page Rule:** `@page { size: A4 portrait; margin: 14mm 12mm; }` forces A4 portrait sizing across modern browsers.
- **Chrome Isolation:** During printing, navigation bars, side controls, toolbars, buttons, and hidden sections are suppressed (`display: none !important`), leaving only the active report section at `100%` page width.
- **Dynamic Branded Header (`printActiveReport` & `beforeprint`):**
  - Before `window.print()` runs, `refreshVisiblePrintHeaders()` populates `.print-report-header` with the configured **School Logo**, uppercase **School Name**, **Report Title**, **Academic Year / Grade / Term metadata**, and **Printed Date**.
  - `.print-only-footer` adds `Official School Academic Record · A4 Portrait Printout` at the bottom.
- **Table Pagination Safety:** `thead { display: table-header-group; }` repeats table column headers across page breaks, while `tr, .stat, .report-tile, .status-item, .bar-row, .chart { break-inside: avoid; }` prevents split rows or clipped summary cards.

### B. Client-Side A4 Portrait PDF Generator (`exportPdf` in `index.html`)
- Generates pure binary PDF 1.4 documents in-browser with zero external CDN libraries:
  - **Page Dimensions:** `W = 595.28`, `H = 841.89` (A4 Portrait), `M = 34` pt margins.
  - **Logo Embedding:** `parsePngImage()` (handles PNG `IHDR` + `IDAT` + `zlib` alpha/palette stripping) and `parseJpegDimensions()` embed the school's uploaded PNG/JPEG logo directly as a PDF `/XObject` `/Image` (`/Im1 Do`) inside the navy header banner.
  - **Charts & Tables:** Draws vector bar charts, multi-term line charts, subject comparison grouped bars, fitted/wrapped cell text, and multi-page headers/footers (`Page X of Y`).
- **Single & Bulk Downloads:**
  - Single report PDFs download directly via `Blob` (`triggerBlobDownload`).
  - **Save All Reports** (`exportView`) uses `getGradeBulkReportData(year, grade)` and an in-browser CRC-32 `STORE` ZIP builder (`buildZipBlob`) to package Term 1–3 Student Reports, Annual Student Reports, Subject Analysis, Term Comparison, Below-40, Distribution, SBA Reports, and Annual Top Performers into a downloadable `.zip` archive.
  - Server-side batch export (`ReportExport.js`) also creates branded Google Docs -> Drive PDFs -> ZIP archives in batched script-lock steps (`exportStart`, `exportNext`, `exportFinish`).

---

## 3. Performance Optimizations & 3-Tier Caching

Because Google Sheets reads are the primary latency bottleneck in Apps Script, Version 2 uses a three-tier caching strategy plus combined RPC endpoints:

### Tier 1 — Per-Execution Memory Cache (`EXEC_CACHE_`)
- Lives in `Code.js` for the duration of a single `google.script.run` invocation.
- Caches `book_()`, `school:branding`, `all_registers`, `setup:base`, and raw 2D sheet arrays (`getSheetDataCached_`) so multi-module calls (such as `getGradeBulkReportDataInternal_`) read each sheet at most **once** per request.

### Tier 2 — Cross-Request Script Cache (`CacheService.getScriptCache()`)
- Versioned cache keys combine a namespace prefix with monotonic version counters stored in `ScriptProperties`:
  - `DATA_CACHE_VERSION` (covers `Marks_Entries`, `SBA_Entries`, registers, setup, analysis)
  - `AUTH_CACHE_VERSION` (covers `Staff_Access`, `Teacher_Assignments`, first-run status)
- Whenever marks are saved (`saveAssessmentMarksInternal_`) or staff/assignments/branding change, the corresponding version counter is incremented (`cacheBumpDataVersion_()` / `cacheBumpAuthVersion_()`), immediately invalidating stale cached JSON without expensive key scans.
- Brand logo strings up to `32,000` characters are persisted in chunked `ScriptProperties` (`SCHOOL_LOGO_CHUNK_0..N`) and cached under `school:branding`.

### Tier 3 — Combined RPC Round Trips & Client Cache (`dashboardCache`)
- **Single-Round-Trip Startup:** `bootstrapApp(savedToken, year, term)` returns first-run status, school branding, restored session metadata, workspace setup, and initial submission status in **one** `google.script.run` call instead of 4 sequential calls.
- **Single-Round-Trip Report Loading:** `getStudentReportWithAnalyses()` and `getGradeBulkReportData()` precompute `readRegister_`, `readStudents_`, and `Term 1–3` analyses once on the server, eliminating redundant round trips during student report viewing and bulk ZIP generation.
- **Client-Side `dashboardCache`:** `index.html` caches analysis, comparison, annual, SBA, and student-report responses in a `Map` (`dashboardCache`) keyed by view + year + grade + term, and clears `dashboardCache` automatically after any marks save or branding update.

---

## 4. Security & Access Control Boundaries

1. **Server-Side Authorization (`AccessAPI.js` & `Auth.js`):**
   - Every protected function pops the `token` argument and runs `authRequire_(token, 'ADMIN' | 'STAFF' | 'SESSION')` on the server.
   - Teacher endpoints additionally enforce `assertTeacherAssignment_(account, grade, subject)` so teachers cannot query or submit marks outside their assigned classes/subjects even if client JS is modified.
2. **Credential & Session Hardening (`Auth.js`):**
   - Passwords require 14–256 characters and are hashed using a per-account random salt + `AUTH_PEPPER` stored in `ScriptProperties` (never in sheet cells).
   - Failed logins are throttled; password changes and resets rotate stored salt/hash credentials, invalidating active tokens.
   - Concurrent mutations (`createFirstAdmin`, `updateSchoolSettings`, `saveAssessmentMarksInternal_`, `exportNextInternal_`) acquire `LockService.getScriptLock()` (`waitLock(30000)`).
3. **Spreadsheet Formula-Injection Guard:**
   - Inputs such as school names, staff names, emails, and audit log fields reject or neutralize leading `=`, `+`, `-`, `@` formula prefixes (`safeAuditCell_`, `accountSafeText_`, `validateSchoolName_`).
4. **Demo Isolation (`/docs`):**
   - Static demo code in `/docs` runs exclusively in-browser via `DemoStorage` (`localStorage`) and never shares tokens, cookies, or endpoints with the production Google Apps Script deployment.