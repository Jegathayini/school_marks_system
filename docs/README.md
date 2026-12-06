# 📚 School Marks System — Documentation & Public Demo Hub

Welcome to the `/docs` folder for **School Marks System (Version 2)**. This directory serves two distinct purposes:

1. **Detailed Technical & User Documentation (`.md`):** Step-by-step guides for first-time school/administrator setup, optional Google Sheets register tabs, school branding, teacher workflows, A4 portrait report printing, caching, and security.
2. **Isolated Public Demo (`index.html`, `demo-data.js`, `demo-storage.js`, `demo-api.js`):** A browser-only interactive sandbox powered by fictional student records (`DEMO-01-001` through `DEMO-13-012`) that lets reviewers explore marks entry, school branding, reports, and A4 portrait print previews without connecting to Google Sheets or bypassing real Apps Script authentication.

---

## 📖 Documentation Index

| Document | Audience | What It Covers |
|---|---|---|
| [`setup-and-demo.md`](setup-and-demo.md) | Administrators, Teachers, Reviewers | Optional register tabs (`Grade 01 to 05`, `06 to 09`, `10 to 11`, `12 to 13`), first-time school/admin UI setup, school branding & logo compression, isolated Demo Mode architecture, and teacher marks-entry workflows. |
| [`reports-and-architecture.md`](reports-and-architecture.md) | Administrators, Developers, Auditors | All 8 academic reports, A4 portrait print CSS & PDF generation (`595.28 × 841.89 pt`), Drive ZIP export, 3-tier Apps Script + browser caching, and server-side RBAC security boundaries. |

---

## 🧪 Isolated Demo Files

| File | Responsibility |
|---|---|
| [`index.html`](index.html) | Static GitHub Pages demo entry page loaded in-browser. |
| [`demo-data.js`](demo-data.js) | Deterministic generator for 156 fictional students across Grades 01–13, Term Exam + SBA marks, and sample crest generator. |
| [`demo-storage.js`](demo-storage.js) | Isolated `localStorage` persistence (`school_marks_demo_v2_final`) with validation, full reset, and first-run setup preview state. |
| [`demo-api.js`](demo-api.js) | In-browser `window.google.script.run` mock matching `AccessAPI.js` signatures, plus runtime A4 portrait print headers, branding UI, and one-click Demo Admin / Teacher launch controls. |

> **Security & Privacy Note:** The `/docs` demo files run 100% inside the visitor's browser. They do not authenticate against Google Apps Script (`Auth.js`), do not read or write any Google Sheet (`Code.js`), and cannot be used to bypass production security controls.