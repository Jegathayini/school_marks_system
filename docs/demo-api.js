/*
 * School Academic Management V2 — Public Demo API & Isolated UI Enhancements.
 * All data, branding, and accounts are fictional and isolated to browser storage.
 * Never connects to Google Sheets, Apps Script, or real school authentication.
 */
(function () {
  'use strict';

  const terms = ['Term 1', 'Term 2', 'Term 3'];
  const subjects = ['Maths', 'Science', 'Tamil', 'English'];
  const allGrades = Array.from({ length: 13 }, (_, i) => 'Grade ' + String(i + 1).padStart(2, '0'));
  const sessionKey = 'school_marks_demo_session';

  const baseAccounts = {
    demo_admin: { password: 'Admin@Demo2026', role: 'ADMIN', name: 'Demo Administrator' },
    demo_teacher: { password: 'Teacher@Demo2026', role: 'TEACHER', name: 'Demo Teacher' }
  };

  const normalizeYear = year => {
    const n = Number(year);
    if (!Number.isInteger(n) || n < 2020 || n > 2100) {
      throw Error('Invalid academic year (expected 2020–2100).');
    }
    return n;
  };

  const normalizeGrade = g => {
    const match = String(g == null ? '' : g).trim().match(/^(?:grade\s*)?0?(\d{1,2})$/i);
    if (!match) return '';
    const num = Number(match[1]);
    return num >= 1 && num <= 13 ? 'Grade ' + String(num).padStart(2, '0') : '';
  };

  const gradeNumber = g => {
    const norm = normalizeGrade(g);
    return norm ? Number(norm.slice(6)) : NaN;
  };

  const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const store = () => DemoStorage.load();

  const validateSchoolName = (value, required = true) => {
    const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    if (!text) {
      if (required) throw Error('School name is required.');
      return 'Demo School (Fictional)';
    }
    if (text.length < 2 || text.length > 120) {
      throw Error('School name must be between 2 and 120 characters.');
    }
    if (/^[=+\-@]/.test(text) || /[\x00-\x1f\x7f]/.test(text)) {
      throw Error('School name contains unsupported control characters.');
    }
    return text;
  };

  const validateLogoDataUrl = value => {
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return '';
    if (!/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
      throw Error('School logo must be a PNG or JPEG image.');
    }
    if (raw.length > 32000) {
      throw Error('Compressed school logo exceeds 32 KB limit.');
    }
    return raw;
  };

  const getBranding = (db = store()) => ({
    schoolName: db.schoolName || 'Demo School (Fictional)',
    academicYear: Number(db.academicYear) || 2026,
    logoDataUrl: db.logoDataUrl || '',
    hasLogo: Boolean(db.logoDataUrl)
  });

  const getAllAccounts = (db = store()) => {
    const map = { ...baseAccounts };
    if (db.demoAdminAlias && db.demoAdminAlias.username && db.demoAdminAlias.password) {
      const u = String(db.demoAdminAlias.username).trim().toLowerCase();
      if (u && !map[u]) {
        map[u] = {
          password: String(db.demoAdminAlias.password),
          role: 'ADMIN',
          name: String(db.demoAdminAlias.name || 'Demo Administrator')
        };
      }
    }
    return map;
  };

  const validateGrade = grade => {
    const norm = normalizeGrade(grade);
    if (!norm) throw Error('Invalid grade.');
    return norm;
  };

  const validateTerm = term => {
    const t = String(term || '').trim();
    if (!terms.includes(t)) throw Error('Invalid term.');
    return t;
  };

  const validateSubject = subject => {
    const s = String(subject || '').trim();
    if (!subjects.includes(s)) throw Error('Invalid subject.');
    return s;
  };

  const validateContext = (year, grade, term) => ({
    year: normalizeYear(year),
    grade: validateGrade(grade),
    term: validateTerm(term)
  });

  const studentsFor = (grade, db = store()) => {
    const gNum = gradeNumber(grade);
    return db.students.filter(s => s.grade === gNum);
  };

  const raw = (s, term, subject, type = 'marks') => s[type]?.[term]?.[subject] ?? null;
  const isAbsent = v => v === 'ABSENT' || v === 'AB';
  const valid = v => typeof v === 'number' && Number.isFinite(v);
  const entered = v => valid(v) || isAbsent(v);
  const score = v => (isAbsent(v) ? 0 : Number(v));
  const mean = vals => (vals.length ? round(vals.reduce((a, b) => a + b, 0) / vals.length) : null);

  const normalizeStoredMark = v => {
    if (v === null || v === undefined || v === '') return '';
    if (isAbsent(v)) return 'ABSENT';
    const n = Number(v);
    return Number.isFinite(n) ? n : '';
  };

  const marksEqual = (a, b) => {
    const na = normalizeStoredMark(a);
    const nb = normalizeStoredMark(b);
    if (na === '' && nb === '') return true;
    if (na === '' || nb === '') return false;
    if (na === 'ABSENT' || nb === 'ABSENT') return na === nb;
    return Math.abs(Number(na) - Number(nb)) < 1e-9;
  };

  const parseSubmittedMark = mark => {
    if (mark === '' || mark === null || mark === undefined) {
      throw Error('Mark cannot be empty.');
    }
    if (typeof mark === 'boolean') {
      throw Error('Invalid mark.');
    }
    const text = String(mark).trim();
    if (!text) {
      throw Error('Mark cannot be empty.');
    }
    if (text.toUpperCase() === 'ABSENT' || text.toUpperCase() === 'AB') {
      return 'ABSENT';
    }
    if (!/^\d+(?:\.\d+)?$/.test(text)) {
      throw Error('Marks must be numeric (0–100) or ABSENT.');
    }
    const num = Number(text);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      throw Error('Marks must be between 0 and 100.');
    }
    return num;
  };

  const userFor = token => {
    const db = store();
    const accounts = getAllAccounts(db);
    const name = String(token || '').replace(/^demo-/, '');
    if (!accounts[name] || sessionStorage.getItem(sessionKey) !== name) {
      throw Error('Please sign in to the demo.');
    }
    return { ...accounts[name], username: name };
  };

  const requireAdmin = token => {
    const acc = userFor(token);
    if (acc.role !== 'ADMIN') {
      throw Error('Administrator access required.');
    }
    return acc;
  };

  const normalizeGradeAssign = input => {
    if (input === null || input === undefined) return null;
    if (typeof input === 'string') {
      const t = input.trim();
      if (!t || t === '*' || t.toUpperCase() === 'ALL') return null;
      input = t.split(',').map(x => x.trim()).filter(Boolean);
    }
    if (!Array.isArray(input)) throw Error('Assigned grades must be a list or ALL.');
    const out = [];
    const seen = new Set();
    for (const item of input) {
      const t = String(item || '').trim();
      if (!t) continue;
      if (t === '*' || t.toUpperCase() === 'ALL') return null;
      const g = normalizeGrade(t);
      if (!g) throw Error('Invalid assigned grade: ' + t);
      if (!seen.has(g)) {
        seen.add(g);
        out.push(g);
      }
    }
    return out.sort();
  };

  const normalizeSubjectAssign = input => {
    if (input === null || input === undefined) return null;
    if (typeof input === 'string') {
      const t = input.trim();
      if (!t || t === '*' || t.toUpperCase() === 'ALL') return null;
      input = t.split(',').map(x => x.trim()).filter(Boolean);
    }
    if (!Array.isArray(input)) throw Error('Assigned subjects must be a list or ALL.');
    const out = [];
    const seen = new Set();
    for (const item of input) {
      const t = String(item || '').trim();
      if (!t) continue;
      if (t === '*' || t.toUpperCase() === 'ALL') return null;
      if (!subjects.includes(t)) throw Error('Unknown subject in assignment: ' + t);
      if (!seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    }
    return out;
  };

  const getAssignmentFor = (username, db = store()) => {
    const a = db.teacherAssignments?.[username];
    if (!a) return { grades: null, subjects: null };
    return {
      grades: Array.isArray(a.grades) ? a.grades.slice() : null,
      subjects: Array.isArray(a.subjects) ? a.subjects.slice() : null
    };
  };

  const assertAssigned = (account, grade, subject, db = store()) => {
    if (!account) throw Error('Please sign in to the demo.');
    if (account.role === 'ADMIN') return;
    const assign = getAssignmentFor(account.username, db);
    if (grade !== undefined && grade !== null && String(grade).trim() !== '') {
      const normGrade = validateGrade(grade);
      if (assign.grades !== null && !assign.grades.includes(normGrade)) {
        throw Error('Access denied: you are not assigned to ' + normGrade + '.');
      }
    }
    if (subject !== undefined && subject !== null && String(subject).trim() !== '') {
      const subj = validateSubject(subject);
      if (assign.subjects !== null && !assign.subjects.includes(subj)) {
        throw Error('Access denied: you are not assigned to subject "' + subj + '".');
      }
    }
  };

  const subjectStats = (grade, term, db = store()) => {
    const list = studentsFor(grade, db);
    return subjects.map(subject => {
      const vals = list.map(s => raw(s, term, subject));
      const present = vals.filter(entered);
      const numeric = present.map(score);
      const count = present.length;
      const expected = list.length;
      return {
        subject,
        enrolled: expected,
        expected,
        entered: count,
        absent: present.filter(isAbsent).length,
        pending: expected - count,
        average: mean(numeric),
        highest: numeric.length ? Math.max(...numeric) : null,
        lowest: numeric.length ? Math.min(...numeric) : null,
        missingIds: list.filter(s => !entered(raw(s, term, subject))).map(s => s.id),
        status: count === expected ? 'completed' : count ? 'partial' : 'pending'
      };
    });
  };

  const analysis = (year, grade, term, db = store()) => {
    const ctx = validateContext(year, grade, term);
    const list = studentsFor(ctx.grade, db);
    const stats = subjectStats(ctx.grade, ctx.term, db);
    const rows = list.map(s => {
      const marks = {};
      const missing = [];
      let total = 0;
      let absent = 0;
      let count = 0;
      for (const subject of subjects) {
        const v = raw(s, ctx.term, subject);
        if (entered(v)) {
          marks[subject] = isAbsent(v) ? 'AB' : v;
          total += score(v);
          count++;
          if (isAbsent(v)) absent++;
        } else {
          missing.push(subject);
        }
      }
      const complete = count === subjects.length && count > 0;
      return {
        id: s.id,
        name: s.name,
        marks,
        missing,
        expected: subjects.length,
        entered: count,
        absent,
        numericCount: count - absent,
        totalRecorded: round(total),
        complete,
        average: complete ? round(total / subjects.length) : null
      };
    });
    const complete = rows.filter(s => s.complete);
    return {
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subjects: stats,
      students: rows,
      studentCount: list.length,
      completeCount: complete.length,
      pendingCount: rows.length - complete.length,
      classAverage: mean(complete.map(s => s.average)),
      warnings: { duplicates: [], invalidOrUnmatched: [] },
      note: 'Fictional demo results. ABSENT is zero; pending marks make student averages incomplete.'
    };
  };

  const buildSubmissionStatus = (year, grade, term, account, db = store()) => {
    const ctx = validateContext(year, grade, term);
    assertAssigned(account, ctx.grade, null, db);
    let stats = subjectStats(ctx.grade, ctx.term, db);
    if (account && account.role === 'TEACHER') {
      const assign = getAssignmentFor(account.username, db);
      if (assign.subjects !== null) {
        const allowed = new Set(assign.subjects);
        stats = stats.filter(s => allowed.has(s.subject));
      }
    }
    const expectedMarks = stats.reduce((n, s) => n + s.expected, 0);
    const enteredMarks = stats.reduce((n, s) => n + s.entered, 0);
    const absentMarks = stats.reduce((n, s) => n + s.absent, 0);
    const missingMarks = Math.max(0, expectedMarks - enteredMarks);
    const numericMarks = Math.max(0, enteredMarks - absentMarks);
    return {
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subjects: stats,
      required: stats.length,
      completed: stats.filter(s => s.status === 'completed').length,
      partial: stats.filter(s => s.status === 'partial').length,
      pending: stats.filter(s => s.status === 'pending').length,
      expectedMarks,
      enteredMarks,
      numericMarks,
      absentMarks,
      missingMarks,
      studentCount: studentsFor(ctx.grade, db).length,
      completionPercentage: expectedMarks > 0 ? round((enteredMarks / expectedMarks) * 100) : 0,
      allComplete: expectedMarks > 0 && missingMarks === 0
    };
  };

  const buildComparisonFromAnalyses = (ctxYear, ctxGrade, analyses, db = store()) => {
    const studentCount = studentsFor(ctxGrade, db).length;
    return {
      year: ctxYear,
      grade: ctxGrade,
      studentCount,
      terms: analyses.map(a => {
        const expected = a.subjects.reduce((n, s) => n + s.expected, 0);
        const count = a.subjects.reduce((n, s) => n + s.entered, 0);
        const absent = a.subjects.reduce((n, s) => n + s.absent, 0);
        return {
          term: a.term,
          entered: count,
          expected,
          absent,
          numeric: Math.max(0, count - absent),
          missing: expected - count,
          completionPercentage: expected > 0 ? round((count / expected) * 100) : 0,
          complete: expected > 0 && count === expected,
          classAverage: a.classAverage
        };
      }),
      subjects: subjects.map(subject => ({
        subject,
        terms: analyses.map(a => {
          const s = a.subjects.find(item => item.subject === subject);
          return {
            term: a.term,
            average: s ? s.average : null,
            entered: s ? s.entered : 0,
            expected: s ? s.expected : 0
          };
        })
      })),
      note: 'Fictional data. AB counts as zero; pending marks are not scored.'
    };
  };

  const comparison = (year, grade) => {
    const y = normalizeYear(year);
    const g = validateGrade(grade);
    const db = store();
    const analyses = terms.map(t => analysis(y, g, t, db));
    return buildComparisonFromAnalyses(y, g, analyses, db);
  };

  const buildStudentReportFromAnalyses = (year, grade, student, analyses) => {
    const termReports = terms.map((term, i) => {
      const result = analyses[i].students.find(s => s.id === student.id);
      const marks = subjects.map(subject => ({
        subject,
        mark: result.marks[subject] ?? null,
        entered: Object.hasOwn(result.marks, subject),
        absent: result.marks[subject] === 'AB'
      }));
      return {
        term,
        marks,
        expected: result.expected,
        entered: result.entered,
        absent: result.absent,
        numericCount: result.numericCount,
        missing: result.expected - result.entered,
        complete: result.complete,
        totalRecorded: result.totalRecorded,
        average: result.average,
        missingSubjects: result.missing
      };
    });
    const complete = termReports.filter(t => t.complete);
    const allComplete = termReports.every(t => t.complete && t.average !== null);
    return {
      year: Number(year),
      grade,
      student: { id: student.id, name: student.name },
      subjects: [...subjects],
      terms: termReports,
      overallAverage: mean(complete.map(t => t.average)),
      annualAverage: allComplete ? mean(termReports.map(t => t.average)) : null,
      allTermsComplete: allComplete,
      warnings: [],
      note: 'Fictional records only; nothing is connected to a school database.'
    };
  };

  const report = (year, grade, id) => {
    const y = normalizeYear(year);
    const g = validateGrade(grade);
    const db = store();
    const student = studentsFor(g, db).find(s => String(s.id) === String(id));
    if (!student) throw Error('Demo student not found.');
    const analyses = terms.map(t => analysis(y, g, t, db));
    return buildStudentReportFromAnalyses(y, g, student, analyses);
  };

  const reportWithAnalyses = (year, grade, id) => {
    const y = normalizeYear(year);
    const g = validateGrade(grade);
    const db = store();
    const student = studentsFor(g, db).find(s => String(s.id) === String(id));
    if (!student) throw Error('Demo student not found.');
    const analyses = terms.map(t => analysis(y, g, t, db));
    return {
      report: buildStudentReportFromAnalyses(y, g, student, analyses),
      analyses
    };
  };

  const gradeBulkReportData = (year, grade) => {
    const y = normalizeYear(year);
    const g = validateGrade(grade);
    const db = store();
    const analyses = terms.map(t => analysis(y, g, t, db));
    const termComparison = buildComparisonFromAnalyses(y, g, analyses, db);
    const list = studentsFor(g, db)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
    const reports = list.map(st => buildStudentReportFromAnalyses(y, g, st, analyses));
    return {
      analyses,
      termComparison,
      reports,
      studentErrors: []
    };
  };

  const annual = (year, grade) => {
    const y = normalizeYear(year);
    const g = validateGrade(grade);
    const db = store();
    const rows = subjects.map(subject => {
      const candidates = [];
      const enrolled = studentsFor(g, db);
      let pending = 0;
      for (const s of enrolled) {
        const marks = terms.map(t => raw(s, t, subject));
        if (!marks.every(entered)) {
          pending++;
          continue;
        }
        candidates.push({
          id: s.id,
          name: s.name,
          terms: marks.map(v => (isAbsent(v) ? 'AB' : v)),
          annualAverage: mean(marks.map(score))
        });
      }
      candidates.sort((a, b) => b.annualAverage - a.annualAverage || a.name.localeCompare(b.name) || String(a.id).localeCompare(String(b.id)));
      let previous = null;
      let rank = 0;
      candidates.forEach((s, i) => {
        if (previous === null || Math.abs(previous - s.annualAverage) > 1e-9) rank = i + 1;
        s.rank = rank;
        previous = s.annualAverage;
      });
      return {
        subject,
        enrolled: enrolled.length,
        complete: candidates.length,
        pending,
        top: pending === 0 ? candidates.filter(s => s.rank <= 3) : []
      };
    });
    return {
      year: y,
      grade: g,
      studentCount: studentsFor(g, db).length,
      ready: rows.length > 0 && rows.every(s => s.pending === 0),
      subjects: rows,
      warnings: [],
      note: 'Fictional annual rankings. All three terms required; ties share ranks.'
    };
  };

  const sbaReport = (year, grade, term) => {
    const ctx = validateContext(year, grade, term);
    const db = store();
    const rows = studentsFor(ctx.grade, db).flatMap(s =>
      subjects.map(subject => {
        const mark = raw(s, ctx.term, subject, 'sba');
        return {
          id: s.id,
          name: s.name,
          subject,
          mark: entered(mark) ? (isAbsent(mark) ? 'ABSENT' : mark) : null,
          status: !entered(mark) ? 'PENDING' : isAbsent(mark) ? 'ABSENT' : 'RECORDED'
        };
      })
    );
    return {
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subjects: [...subjects],
      results: rows,
      total: rows.length,
      recorded: rows.filter(r => r.status !== 'PENDING').length,
      pending: rows.filter(r => r.status === 'PENDING').length,
      warnings: []
    };
  };

  const pendingSBA = (year, grade, term, subject) => {
    const ctx = validateContext(year, grade, term);
    const subj = validateSubject(subject);
    const list = studentsFor(ctx.grade).map(s => ({ id: s.id, name: s.name, mark: raw(s, ctx.term, subj, 'sba') }));
    const count = list.filter(s => entered(s.mark)).length;
    return {
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subject: subj,
      total: list.length,
      completed: count,
      pending: list.length - count,
      students: list.map(s => ({
        id: s.id,
        name: s.name,
        status: entered(s.mark) ? (isAbsent(s.mark) ? 'ABSENT' : 'COMPLETED') : 'PENDING',
        mark: entered(s.mark) ? (isAbsent(s.mark) ? 'ABSENT' : s.mark) : null
      }))
    };
  };

  const subjectMarksForEntry = (year, grade, term, subject, assessmentType) => {
    const ctx = validateContext(year, grade, term);
    const subj = validateSubject(subject);
    const kind = String(assessmentType || 'EXAM').trim().toUpperCase();
    if (kind !== 'EXAM' && kind !== 'SBA') throw Error('Invalid assessment type.');
    const prop = kind === 'SBA' ? 'sba' : 'marks';
    const metaProp = kind === 'SBA' ? 'sbaMeta' : 'marksMeta';
    const list = studentsFor(ctx.grade);
    let recordedCount = 0;
    let pendingCount = 0;
    const students = list.map(s => {
      const m = raw(s, ctx.term, subj, prop);
      const meta = s[metaProp]?.[ctx.term]?.[subj] || {};
      if (!entered(m)) {
        pendingCount++;
        return {
          id: s.id,
          name: s.name,
          mark: null,
          status: 'PENDING',
          updatedAt: '',
          submittedBy: '',
          duplicate: false
        };
      }
      recordedCount++;
      const abs = isAbsent(m);
      return {
        id: s.id,
        name: s.name,
        mark: abs ? 'ABSENT' : Number(m),
        status: abs ? 'ABSENT' : 'RECORDED',
        updatedAt: meta.updatedAt || '',
        submittedBy: meta.submittedBy || '',
        duplicate: false
      };
    });
    return {
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subject: subj,
      assessmentType: kind,
      total: students.length,
      entered: recordedCount,
      pending: pendingCount,
      warnings: [],
      students
    };
  };

  const validateBatch = (payload, account) => {
    if (!payload || typeof payload !== 'object') throw Error('Invalid submission payload.');
    const ctx = validateContext(payload.year, payload.grade, payload.term);
    const subj = validateSubject(payload.subject);
    assertAssigned(account, ctx.grade, subj);
    const db = store();
    const list = studentsFor(ctx.grade, db);
    const idSet = new Set(list.map(s => String(s.id)));
    const studentMap = new Map(list.map(s => [String(s.id), s]));
    const seen = new Set();
    const accepted = [];
    const skipped = [];
    const errors = [];
    let newCount = 0;
    let updateCount = 0;
    let unchangedCount = 0;

    for (const item of payload.marks || []) {
      const id = String(item?.id || '').trim();
      if (!id || !idSet.has(id)) {
        errors.push(`Invalid or unenrolled student: ${id || '(missing)'}`);
        continue;
      }
      if (seen.has(id)) {
        errors.push(`Duplicate student in submission: ${id}`);
        continue;
      }
      seen.add(id);
      if (item.mark === '' || item.mark === null || item.mark === undefined) {
        skipped.push(id);
        continue;
      }
      try {
        const parsed = parseSubmittedMark(item.mark);
        const existingVal = raw(studentMap.get(id), ctx.term, subj);
        let mode = 'CREATE';
        if (entered(existingVal)) {
          if (marksEqual(existingVal, parsed)) {
            mode = 'UNCHANGED';
            unchangedCount++;
          } else {
            mode = 'UPDATE';
            updateCount++;
          }
        } else {
          newCount++;
        }
        accepted.push({ id, mark: parsed, mode });
      } catch (err) {
        errors.push(`${id}: ${err.message}`);
      }
    }

    return {
      valid: errors.length === 0 && accepted.length > 0,
      year: ctx.year,
      grade: ctx.grade,
      term: ctx.term,
      subject: subj,
      acceptedCount: accepted.length,
      newCount,
      updateCount,
      unchangedCount,
      skippedCount: skipped.length,
      errorCount: errors.length,
      accepted,
      skipped,
      errors
    };
  };

  /**
   * Direct teacher & admin mark saves/updates without an admin approval block.
   * Logs background audit records in db.marksAudit (non-blocking, demo localStorage only).
   */
  const save = (payload, token, type) => {
    const account = userFor(token);
    if (!payload || typeof payload !== 'object') throw Error('Invalid submission.');
    const ctx = validateContext(payload.year, payload.grade, payload.term);
    const subj = validateSubject(payload.subject);
    const db = store();
    assertAssigned(account, ctx.grade, subj, db);
    const list = studentsFor(ctx.grade, db);
    const seen = new Set();
    const changes = [];
    let unchanged = 0;
    const nowIso = new Date().toISOString();

    for (const item of payload.marks || []) {
      const id = String(item?.id || '').trim();
      if (seen.has(id)) throw Error('Duplicate student in submission: ' + id);
      seen.add(id);
      const student = list.find(s => String(s.id) === id);
      if (!student) throw Error('Invalid student: ' + id);
      if (item.mark === '' || item.mark === null || item.mark === undefined) continue;
      const v = parseSubmittedMark(item.mark);
      const existing = raw(student, ctx.term, subj, type);
      if (entered(existing)) {
        if (marksEqual(existing, v)) {
          unchanged++;
          continue;
        }
        changes.push({
          student,
          value: v,
          action: 'UPDATE',
          oldMark: isAbsent(existing) ? 'ABSENT' : Number(existing)
        });
      } else {
        changes.push({
          student,
          value: v,
          action: 'CREATE',
          oldMark: ''
        });
      }
    }

    if (!changes.length && unchanged === 0) {
      throw Error('Enter at least one mark.');
    }

    let added = 0;
    let updated = 0;
    const metaProp = type === 'sba' ? 'sbaMeta' : 'marksMeta';
    const assessmentLabel = type === 'sba' ? 'SBA' : 'EXAM';

    for (const ch of changes) {
      ch.student[type] ||= {};
      ch.student[type][ctx.term] ||= {};
      ch.student[type][ctx.term][subj] = ch.value;
      ch.student[metaProp] ||= {};
      ch.student[metaProp][ctx.term] ||= {};
      ch.student[metaProp][ctx.term][subj] = {
        updatedAt: nowIso,
        submittedBy: account.username
      };
      if (ch.action === 'UPDATE') updated++;
      else added++;
    }

    try {
      db.marksAudit ||= [];
      for (const ch of changes) {
        db.marksAudit.push({
          timestamp: nowIso,
          username: account.username,
          role: account.role,
          assessmentType: assessmentLabel,
          year: ctx.year,
          grade: ctx.grade,
          term: ctx.term,
          studentId: ch.student.id,
          studentName: ch.student.name,
          subject: subj,
          action: ch.action,
          oldMark: ch.oldMark,
          newMark: ch.value
        });
      }
      if (db.marksAudit.length > 2000) {
        db.marksAudit = db.marksAudit.slice(-2000);
      }
    } catch (auditErr) {
      console.warn('Demo audit log failed:', auditErr);
    }

    DemoStorage.save(db);
    return { added, updated, unchanged, total: added + updated };
  };

  const buildSetupPayload = (account, db = store()) => {
    const schoolSettings = getBranding(db);
    if (account.role === 'ADMIN') {
      return {
        grades: [...allGrades],
        subjects: [...subjects],
        subjectsByGrade: Object.fromEntries(allGrades.map(g => [g, [...subjects]])),
        registerSheets: Object.fromEntries(allGrades.map(g => [g, 'Fictional demo registers'])),
        registerSheet: 'Fictional demo registers',
        schoolSettings,
        isRestricted: false,
        assignedGrades: null,
        assignedSubjects: null,
        role: 'ADMIN'
      };
    }
    const assign = getAssignmentFor(account.username, db);
    const grades = assign.grades ? allGrades.filter(g => assign.grades.includes(g)) : [...allGrades];
    const allowedSubjs = assign.subjects ? subjects.filter(s => assign.subjects.includes(s)) : [...subjects];
    return {
      grades,
      subjects: allowedSubjs,
      subjectsByGrade: Object.fromEntries(grades.map(g => [g, [...allowedSubjs]])),
      registerSheets: Object.fromEntries(grades.map(g => [g, 'Fictional demo registers'])),
      registerSheet: 'Fictional demo registers',
      schoolSettings,
      isRestricted: Boolean(assign.grades || assign.subjects),
      assignedGrades: assign.grades ? assign.grades.slice() : null,
      assignedSubjects: assign.subjects ? assign.subjects.slice() : null,
      role: 'TEACHER'
    };
  };

  const api = {
    /* ---- First-Run & School Branding (Demo Browser-Only State) ---- */
    getFirstRunStatus() {
      const db = store();
      return {
        initialized: true,
        needsAdminSetup: db.demoSetupCompleted === false,
        schoolSettings: getBranding(db)
      };
    },
    createFirstAdmin(name, username, password, email, schoolName, academicYear, logoDataUrl) {
      const db = store();
      if (db.demoSetupCompleted !== false) {
        throw Error('Demo setup is already initialized. Use "Preview First-Time Setup" or "Reset demo" to test setup again.');
      }
      const cleanName = String(name || '').trim();
      const cleanUser = String(username || '').trim().toLowerCase();
      const pwd = String(password || '');
      if (cleanName.length < 2 || cleanName.length > 100) {
        throw Error('Administrator name must be 2–100 characters.');
      }
      if (!/^[a-z][a-z0-9._-]{3,31}$/.test(cleanUser)) {
        throw Error('Username must be 4–32 characters starting with a letter.');
      }
      if (pwd.length < 14 || pwd.length > 256) {
        throw Error('Password must be 14–256 characters.');
      }
      const validSchoolName = validateSchoolName(schoolName, true);
      const validYear = normalizeYear(academicYear);
      const validLogo = validateLogoDataUrl(logoDataUrl || '');

      db.schoolName = validSchoolName;
      db.academicYear = validYear;
      db.logoDataUrl = validLogo;
      db.demoSetupCompleted = true;
      db.demoAdminAlias = {
        username: cleanUser,
        name: cleanName,
        email: String(email || '').trim(),
        password: pwd
      };
      DemoStorage.save(db);
      return {
        success: true,
        username: cleanUser,
        name: cleanName,
        schoolSettings: getBranding(db)
      };
    },
    getSchoolSettings(token) {
      userFor(token);
      return getBranding(store());
    },
    updateSchoolSettings(settings, token) {
      requireAdmin(token);
      if (!settings || typeof settings !== 'object') {
        throw Error('School settings object is required.');
      }
      const db = store();
      db.schoolName = validateSchoolName(settings.schoolName, true);
      db.academicYear = normalizeYear(settings.academicYear);
      db.logoDataUrl = validateLogoDataUrl(settings.logoDataUrl || '');
      DemoStorage.save(db);
      return getBranding(db);
    },

    /* ---- Authentication & Fast Bootstrap ---- */
    login(username, password) {
      const db = store();
      const accounts = getAllAccounts(db);
      const u = String(username || '').trim().toLowerCase();
      const account = accounts[u];
      if (!account || account.password !== password) {
        return { success: false, message: 'Invalid demo username or password.' };
      }
      return { success: true, user: { username: u, name: account.name, role: account.role } };
    },
    authLogin(username, password) {
      const result = this.login(username, password);
      if (!result.success) throw Error(result.message);
      sessionStorage.setItem(sessionKey, result.user.username);
      return {
        token: 'demo-' + result.user.username,
        role: result.user.role,
        name: result.user.name,
        mustChangePassword: false,
        schoolSettings: getBranding(store())
      };
    },
    authSession(token) {
      const account = userFor(token);
      return {
        role: account.role,
        name: account.name,
        mustChangePassword: false,
        schoolSettings: getBranding(store())
      };
    },
    authLogout() {
      sessionStorage.removeItem(sessionKey);
      return true;
    },
    resetDemo() {
      sessionStorage.removeItem(sessionKey);
      return DemoStorage.reset();
    },
    previewFirstRunSetup() {
      sessionStorage.removeItem(sessionKey);
      return DemoStorage.resetToFirstRunSetup();
    },
    getWorkspaceInit(year, term, token) {
      const account = userFor(token);
      const db = store();
      const setup = buildSetupPayload(account, db);
      const schoolSettings = setup.schoolSettings;
      const y = Number(year) || schoolSettings.academicYear || 2026;
      const t = terms.includes(String(term || '').trim()) ? String(term).trim() : 'Term 1';
      let initialGrade = '';
      let initialStatus = null;
      if (setup.grades.length > 0) {
        initialGrade = setup.grades[0];
        try {
          initialStatus = buildSubmissionStatus(y, initialGrade, t, account, db);
        } catch (_e) {
          initialStatus = null;
        }
      }
      return { setup, schoolSettings, initialGrade, initialStatus };
    },
    bootstrapApp(savedToken, year, term) {
      const db = store();
      const schoolSettings = getBranding(db);
      if (db.demoSetupCompleted === false) {
        return {
          needsAdminSetup: true,
          schoolSettings,
          session: null,
          workspace: null
        };
      }
      let user = null;
      if (typeof savedToken === 'string' && savedToken.startsWith('demo-')) {
        try {
          user = userFor(savedToken);
        } catch (_e) {
          user = null;
        }
      }
      let workspace = null;
      if (user) {
        try {
          workspace = this.getWorkspaceInit(year, term, 'demo-' + user.username);
        } catch (_e) {
          workspace = null;
        }
      }
      return {
        needsAdminSetup: false,
        schoolSettings,
        session: user
          ? {
              username: user.username,
              name: user.name,
              role: user.role,
              mustChangePassword: false
            }
          : null,
        workspace
      };
    },

    /* ---- Setup & Staff Marks Entry ---- */
    getSetup(token) {
      const account = userFor(token);
      return buildSetupPayload(account, store());
    },
    getStudents(grade, subject, token) {
      const account = userFor(token);
      assertAssigned(account, grade, subject);
      return studentsFor(grade).map(s => ({ id: s.id, name: s.name }));
    },
    getStudentsForGrade(grade, subject, token) {
      return this.getStudents(grade, subject, token);
    },
    getSubmissionStatus(year, grade, term, token) {
      const account = userFor(token);
      return buildSubmissionStatus(year, grade, term, account);
    },
    getSubmissionSummary(year, grade, term, token) {
      const account = userFor(token);
      const status = buildSubmissionStatus(year, grade, term, account);
      return {
        year: status.year,
        grade: status.grade,
        term: status.term,
        studentCount: status.studentCount,
        expectedMarks: status.expectedMarks,
        enteredMarks: status.enteredMarks,
        numericMarks: status.numericMarks,
        absentMarks: status.absentMarks,
        missingMarks: status.missingMarks,
        completionPercentage: status.completionPercentage,
        completedSubjects: status.completed,
        partialSubjects: status.partial,
        pendingSubjects: status.pending,
        allComplete: status.allComplete
      };
    },
    getSubjectMarksForEntry(year, grade, term, subject, assessmentType, token) {
      const account = userFor(token);
      assertAssigned(account, grade, subject);
      return subjectMarksForEntry(year, grade, term, subject, assessmentType);
    },
    checkMarkExists(year, grade, term, studentId, subject, token) {
      const account = userFor(token);
      const ctx = validateContext(year, grade, term);
      const subj = validateSubject(subject);
      assertAssigned(account, ctx.grade, subj);
      const student = studentsFor(ctx.grade).find(s => String(s.id) === String(studentId).trim());
      if (!student) throw Error('Student not found.');
      const val = raw(student, ctx.term, subj);
      const hasMark = entered(val);
      return { exists: hasMark, mark: hasMark ? val : null, duplicate: false, count: hasMark ? 1 : 0, rows: [] };
    },
    getPendingStudents(year, grade, term, subject, token) {
      const account = userFor(token);
      const ctx = validateContext(year, grade, term);
      const subj = validateSubject(subject);
      assertAssigned(account, ctx.grade, subj);
      const list = studentsFor(ctx.grade);
      const pending = list
        .filter(s => !entered(raw(s, ctx.term, subj)))
        .map(s => ({ id: s.id, name: s.name }));
      return {
        year: ctx.year,
        grade: ctx.grade,
        term: ctx.term,
        subject: subj,
        enrolled: list.length,
        pending: pending.length,
        entered: list.length - pending.length,
        students: pending
      };
    },
    validateMarksSubmission(payload, token) {
      const account = userFor(token);
      return validateBatch(payload, account);
    },
    getSBAPendingStudents(year, grade, term, subject, token) {
      const account = userFor(token);
      assertAssigned(account, grade, subject);
      return pendingSBA(year, grade, term, subject);
    },
    saveMarks(payload, token) {
      return save(payload, token, 'marks');
    },
    saveSBAMarks(payload, token) {
      return save(payload, token, 'sba');
    },

    /* ---- Administrator-Only Analysis & Reporting ---- */
    getDashboardData(year, grade, term, token) {
      const admin = requireAdmin(token);
      return {
        analysis: analysis(year, grade, term),
        submission: buildSubmissionStatus(year, grade, term, admin)
      };
    },
    getAnalysis(year, grade, term, token) {
      requireAdmin(token);
      return analysis(year, grade, term);
    },
    getTermComparison(year, grade, token) {
      requireAdmin(token);
      return comparison(year, grade);
    },
    getSubjectTermComparison(year, grade, subject, token) {
      requireAdmin(token);
      const subj = validateSubject(subject);
      const comp = comparison(year, grade);
      const found = comp.subjects.find(item => item.subject === subj);
      return {
        year: comp.year,
        grade: comp.grade,
        subject: subj,
        terms: found ? found.terms : [],
        note: comp.note
      };
    },
    getAnnualTopPerformers(year, grade, token) {
      requireAdmin(token);
      return annual(year, grade);
    },
    getSBAReport(year, grade, term, token) {
      requireAdmin(token);
      return sbaReport(year, grade, term);
    },
    getReportStudents(grade, token) {
      requireAdmin(token);
      validateGrade(grade);
      return studentsFor(grade)
        .map(s => ({ id: s.id, name: s.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    getStudentReport(year, grade, id, token) {
      requireAdmin(token);
      return report(year, grade, id);
    },
    getStudentReportWithAnalyses(year, grade, id, token) {
      requireAdmin(token);
      return reportWithAnalyses(year, grade, id);
    },
    getGradeBulkReportData(year, grade, token) {
      requireAdmin(token);
      return gradeBulkReportData(year, grade);
    },
    getMarksAuditLog(year, grade, limit, token) {
      requireAdmin(token);
      const db = store();
      const entries = Array.isArray(db.marksAudit) ? db.marksAudit.slice() : [];
      const yearFilter = year !== null && year !== undefined && String(year).trim() !== '' && String(year).trim().toUpperCase() !== 'ALL'
        ? Number(year)
        : null;
      const gradeFilter = grade && String(grade).trim().toUpperCase() !== 'ALL'
        ? validateGrade(grade)
        : '';
      const max = Math.max(1, Math.min(500, Number(limit) || 100));
      const filtered = [];
      for (let i = entries.length - 1; i >= 0; i--) {
        const e = entries[i];
        if (yearFilter !== null && Number(e.year) !== yearFilter) continue;
        if (gradeFilter && normalizeGrade(e.grade) !== gradeFilter) continue;
        filtered.push(e);
        if (filtered.length >= max) break;
      }
      return { entries: filtered, total: filtered.length };
    },
    adminListTeachers(token) {
      requireAdmin(token);
      const db = store();
      const assign = getAssignmentFor('demo_teacher', db);
      return [{
        name: 'Demo Teacher',
        username: 'demo_teacher',
        email: '',
        active: true,
        assignedGrades: assign.grades,
        assignedSubjects: assign.subjects
      }];
    },
    adminSetTeacherAssignments(username, assignedGrades, assignedSubjects, token) {
      requireAdmin(token);
      const u = String(username || '').trim().toLowerCase();
      if (u !== 'demo_teacher') {
        throw Error('Only the demo_teacher account exists in the public demo.');
      }
      const grades = normalizeGradeAssign(assignedGrades);
      const subjs = normalizeSubjectAssign(assignedSubjects);
      const db = store();
      db.teacherAssignments ||= {};
      db.teacherAssignments[u] = { grades, subjects: subjs };
      DemoStorage.save(db);
      return { username: u, assignedGrades: grades, assignedSubjects: subjs };
    },
    adminCreateTeacher() { throw Error('Account creation is disabled in the public demo.'); },
    adminResetTeacherPassword() { throw Error('Password resets are disabled in the public demo.'); },
    adminSetTeacherActive() { throw Error('Account changes are disabled in the public demo.'); },
    authChangePassword() { throw Error('Password changes are disabled in the public demo.'); }
  };

  window.DemoAPI = api;

  function invoke(method, args, success, failure) {
    Promise.resolve()
      .then(() => {
        if (typeof api[method] !== 'function') {
          throw Error('Unsupported demo function: ' + String(method));
        }
        return api[method](...args);
      })
      .then(value => success?.(value))
      .catch(error => {
        if (failure) failure(error);
        else console.error('Demo operation failed:', error);
      });
  }

  function runner(success, failure) {
    return new Proxy({}, {
      get(_target, method) {
        if (method === 'withSuccessHandler') return fn => runner(fn, failure);
        if (method === 'withFailureHandler') return fn => runner(success, fn);
        if (method === 'then') return undefined;
        return (...args) => invoke(method, args, success, failure);
      }
    });
  }

  window.google = { script: { run: runner(undefined, undefined) } };

  /* ========== ISOLATED DEMO UI ENHANCEMENTS (BRANDING, SETUP WIZARD & A4 PORTRAIT PRINT) ========== */

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function compressDemoLogoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        resolve('');
        return;
      }
      const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
      if (!allowed.includes(String(file.type || '').toLowerCase())) {
        reject(new Error('Please choose a PNG, JPEG, WEBP, or GIF logo image.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Unable to read logo file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Selected file is not a valid image.'));
        img.onload = () => {
          const maxSide = 160;
          const origW = img.naturalWidth || img.width || 160;
          const origH = img.naturalHeight || img.height || 160;
          const scale = Math.min(1, maxSide / Math.max(origW, origH));
          const w = Math.max(1, Math.round(origW * scale));
          const h = Math.max(1, Math.round(origH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/jpeg', 0.84);
          if (out.length > 24000) out = canvas.toDataURL('image/jpeg', 0.70);
          if (out.length > 30000) out = canvas.toDataURL('image/jpeg', 0.55);
          if (out.length > 32000) {
            reject(new Error('Compressed logo exceeds 32 KB limit. Choose a simpler image.'));
            return;
          }
          resolve(out);
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function injectDemoStyles() {
    if (byId('demoV2EnhancementStyles')) return;
    const style = document.createElement('style');
    style.id = 'demoV2EnhancementStyles';
    style.textContent = `
      .demo-mode-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fcd34d;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: .04em;
        text-transform: uppercase;
      }
      .demo-header-brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .demo-header-logo {
        width: 44px;
        height: 44px;
        border-radius: 9px;
        background: #ffffff;
        padding: 3px;
        object-fit: contain;
        flex: 0 0 auto;
      }
      .demo-logo-box {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 8px;
        padding: 10px 12px;
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        background: #f8fafc;
      }
      .demo-logo-preview {
        width: 52px;
        height: 52px;
        border-radius: 8px;
        border: 1px solid #dce5f2;
        background: #ffffff;
        object-fit: contain;
        flex: 0 0 auto;
      }
      .print-report-header {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px 16px;
        margin: 0 0 16px 0;
        border: 1px solid #d4dfee;
        border-top: 4px solid #122b55;
        border-radius: 10px;
        background: #f7faff;
      }
      .print-report-logo {
        width: 58px;
        height: 58px;
        border-radius: 8px;
        border: 1px solid #d4dfee;
        background: #ffffff;
        padding: 3px;
        object-fit: contain;
        flex: 0 0 auto;
      }
      .print-report-text { flex: 1 1 auto; min-width: 0; }
      .print-school-name {
        font-size: 16px;
        font-weight: 800;
        color: #122b55;
        text-transform: uppercase;
        letter-spacing: .04em;
        line-height: 1.25;
      }
      .print-report-title {
        font-size: 14px;
        font-weight: 700;
        color: #1e3a6e;
        margin-top: 3px;
      }
      .print-report-meta {
        font-size: 12px;
        color: #4b5e78;
        margin-top: 4px;
        line-height: 1.45;
      }
      .print-only-footer { display: none; }
      @page {
        size: A4 portrait;
        margin: 14mm 12mm;
      }
      @media print {
        html, body {
          background: #ffffff !important;
          margin: 0 !important;
          padding: 0 !important;
          color: #111827 !important;
          font-size: 11px !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        header, nav, .back, .toolbar, .print-hide, button, .actions,
        #authGate, #passwordGate, #accountsView, #teacherView, #analysisMenu, #exportView,
        main > section.hidden, .screen-report-intro {
          display: none !important;
        }
        main {
          margin: 0 !important;
          padding: 0 !important;
          max-width: none !important;
          width: 100% !important;
        }
        main > section:not(.hidden) {
          display: block !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .card {
          box-shadow: none !important;
          border: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          border-radius: 0 !important;
          background: #ffffff !important;
        }
        .print-report-header {
          display: flex !important;
          margin-bottom: 12px !important;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .print-only-footer {
          display: block !important;
          margin-top: 14px;
          padding-top: 8px;
          border-top: 1px solid #cbd5e1;
          font-size: 10px;
          color: #475569;
        }
        .tablewrap { overflow: visible !important; margin: 10px 0 !important; }
        table {
          width: 100% !important;
          min-width: 0 !important;
          border-collapse: collapse !important;
          font-size: 10.5px !important;
        }
        thead { display: table-header-group; }
        th, td {
          padding: 6px 7px !important;
          border-bottom: 1px solid #dce5f2 !important;
        }
        th {
          background: #eef3fa !important;
          color: #122b55 !important;
        }
        tr, .stat, .report-tile, .status-item, .bar-row, .chart {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        h1, h2, h3 {
          break-after: avoid;
          page-break-after: avoid;
        }
        .stats {
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          gap: 8px !important;
          margin: 10px 0 !important;
        }
        .report-summary {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 8px !important;
          margin: 10px 0 !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function applyDemoBrandingToDOM(settings, syncYears = false) {
    const branding = settings || getBranding(store());
    const schoolTitle = branding.schoolName || 'Demo School (Fictional)';
    const yearVal = Number(branding.academicYear) || 2026;

    document.title = schoolTitle + ' — Demo Mode';

    const headerTitle = byId('demoHeaderSchoolTitle');
    if (headerTitle) headerTitle.textContent = schoolTitle;
    const headerSub = byId('demoHeaderSchoolSub');
    if (headerSub) {
      headerSub.textContent = 'Academic Year ' + yearVal + ' · Isolated Demo Mode (Browser Storage)';
    }
    const headerLogo = byId('demoHeaderSchoolLogo');
    if (headerLogo) {
      if (branding.logoDataUrl) {
        headerLogo.src = branding.logoDataUrl;
        headerLogo.classList.remove('hidden');
      } else {
        headerLogo.removeAttribute('src');
        headerLogo.classList.add('hidden');
      }
    }

    const authTitle = byId('demoAuthSchoolTitle');
    if (authTitle) authTitle.textContent = schoolTitle;
    const authYear = byId('demoAuthYearNote');
    if (authYear) authYear.textContent = 'Academic Year ' + yearVal + ' · Public Demo';
    const authLogo = byId('demoAuthSchoolLogo');
    if (authLogo) {
      if (branding.logoDataUrl) {
        authLogo.src = branding.logoDataUrl;
        authLogo.classList.remove('hidden');
      } else {
        authLogo.removeAttribute('src');
        authLogo.classList.add('hidden');
      }
    }

    const sName = byId('demoSettingsSchoolName');
    if (sName) sName.value = schoolTitle;
    const sYear = byId('demoSettingsAcademicYear');
    if (sYear) sYear.value = String(yearVal);
    updateDemoLogoPreview('demoSettings', branding.logoDataUrl);

    if (syncYears) {
      ['year', 'analysisYear', 'termYear', 'reportYear', 'below40Year', 'distributionYear', 'annualYear', 'sbaYear', 'auditYear', 'exportYear'].forEach(id => {
        const input = byId(id);
        if (input) input.value = String(yearVal);
      });
    }
  }

  function updateDemoLogoPreview(prefix, dataUrl) {
    const box = byId(prefix + 'LogoBox');
    const img = byId(prefix + 'LogoPreview');
    const info = byId(prefix + 'LogoInfo');
    if (!box || !img) return;
    if (dataUrl) {
      img.src = dataUrl;
      box.classList.remove('hidden');
      if (info) {
        info.textContent = 'Optimized PNG/JPEG · ' + Math.max(1, Math.round(dataUrl.length / 1024)) + ' KB';
      }
    } else {
      img.removeAttribute('src');
      box.classList.add('hidden');
      if (info) info.textContent = '';
    }
  }

  function renderDemoPrintHeader(hostId, title, metaText) {
    const host = byId(hostId);
    if (!host) return;
    const branding = getBranding(store());
    host.replaceChildren();

    if (branding.logoDataUrl) {
      const img = document.createElement('img');
      img.className = 'print-report-logo';
      img.src = branding.logoDataUrl;
      img.alt = branding.schoolName + ' Logo';
      host.appendChild(img);
    }

    const textWrap = document.createElement('div');
    textWrap.className = 'print-report-text';

    const schoolEl = document.createElement('div');
    schoolEl.className = 'print-school-name';
    schoolEl.textContent = branding.schoolName;

    const titleEl = document.createElement('div');
    titleEl.className = 'print-report-title';
    titleEl.textContent = title;

    const metaEl = document.createElement('div');
    metaEl.className = 'print-report-meta';
    metaEl.textContent = (metaText ? metaText + ' · ' : '') + 'Printed (Demo): ' + new Date().toLocaleDateString();

    textWrap.append(schoolEl, titleEl, metaEl);
    host.appendChild(textWrap);
    host.classList.remove('hidden');
  }

  function refreshAllVisibleDemoPrintHeaders() {
    const active = document.querySelector('main > section:not(.hidden)');
    if (!active) return;
    const branding = getBranding(store());
    const id = active.id;

    if (id === 'subjectView') {
      const meta = (byId('analysisMessage')?.textContent || '').trim() ||
        `${byId('analysisGrade')?.value || ''} · ${byId('analysisTerm')?.value || ''} · Academic Year ${byId('analysisYear')?.value || branding.academicYear}`;
      renderDemoPrintHeader('demoSubjectPrintHeader', 'Subject-wise Analysis Report', meta);
    } else if (id === 'below40View') {
      renderDemoPrintHeader(
        'demoBelow40PrintHeader',
        `${byId('below40Grade')?.value || ''} - Students Scoring Below 40`,
        `Academic Year: ${byId('below40Year')?.value || branding.academicYear} · ${byId('below40Term')?.value || ''}`
      );
    } else if (id === 'distributionView') {
      renderDemoPrintHeader(
        'demoDistributionPrintHeader',
        `${byId('distributionGrade')?.value || ''} - Exam Marks Distribution`,
        `Academic Year: ${byId('distributionYear')?.value || branding.academicYear} · ${byId('distributionTerm')?.value || ''}`
      );
    } else if (id === 'termView') {
      const meta = (byId('termMessage')?.textContent || '').trim() ||
        `${byId('termGrade')?.value || ''} · Academic Year ${byId('termYear')?.value || branding.academicYear}`;
      renderDemoPrintHeader('demoTermPrintHeader', 'Term-wise Comparison Report', meta);
    } else if (id === 'annualView') {
      const g = byId('annualGrade')?.value || '';
      renderDemoPrintHeader(
        'demoAnnualPrintHeader',
        g === 'ALL' ? 'Annual Subject Top Performers - All Grades' : `${g} - Annual Subject Top Performers`,
        `Academic Year: ${byId('annualYear')?.value || branding.academicYear} · Prize Giving Rankings`
      );
    } else if (id === 'sbaView') {
      renderDemoPrintHeader(
        'demoSbaPrintHeader',
        `${byId('sbaGrade')?.value || ''} - SBA Assessment Report`,
        `Academic Year: ${byId('sbaYear')?.value || branding.academicYear} · ${byId('sbaTerm')?.value || ''}`
      );
    } else if (id === 'studentView') {
      const studentName = byId('reportName')?.textContent || 'Student Performance Report';
      const studentMeta = byId('reportMeta')?.textContent || `Academic Year: ${byId('reportYear')?.value || branding.academicYear}`;
      renderDemoPrintHeader('demoStudentPrintHeader', `Student Performance Report — ${studentName}`, studentMeta);
    } else if (id === 'auditLogView') {
      renderDemoPrintHeader(
        'demoAuditPrintHeader',
        'Marks Edit Audit Log',
        `Academic Year: ${byId('auditYear')?.value || branding.academicYear} · Grade: ${byId('auditGrade')?.value || 'ALL'}`
      );
    }
  }

  function printDemoReport(sectionId) {
    if (sectionId && byId(sectionId)?.classList.contains('hidden')) return;
    refreshAllVisibleDemoPrintHeaders();
    window.print();
  }

  function setupReportPrintChrome() {
    const sections = [
      { id: 'subjectView', headerId: 'demoSubjectPrintHeader', title: 'Subject-wise Analysis Report', btnLabel: 'Print A4' },
      { id: 'below40View', headerId: 'demoBelow40PrintHeader', title: 'Students Scoring Below 40', btnLabel: 'Print A4' },
      { id: 'distributionView', headerId: 'demoDistributionPrintHeader', title: 'Exam Marks Distribution', btnLabel: 'Print A4' },
      { id: 'termView', headerId: 'demoTermPrintHeader', title: 'Term-wise Comparison Report', btnLabel: 'Print A4' },
      { id: 'annualView', headerId: 'demoAnnualPrintHeader', title: 'Annual Top Performers', btnLabel: 'Print A4' },
      { id: 'sbaView', headerId: 'demoSbaPrintHeader', title: 'SBA Assessment Report', btnLabel: 'Print A4' },
      { id: 'studentView', headerId: 'demoStudentPrintHeader', title: 'Student Performance Report', btnLabel: 'Print A4 Report' },
      { id: 'auditLogView', headerId: 'demoAuditPrintHeader', title: 'Marks Edit Audit Log', btnLabel: 'Print A4 Log' }
    ];

    for (const cfg of sections) {
      const sec = byId(cfg.id);
      if (!sec) continue;
      const card = sec.querySelector('.card');
      if (!card) continue;

      if (!byId(cfg.headerId)) {
        const headerDiv = document.createElement('div');
        headerDiv.id = cfg.headerId;
        headerDiv.className = 'print-report-header';
        if (cfg.id === 'studentView') {
          const reportContent = byId('reportContent');
          if (reportContent) {
            reportContent.insertBefore(headerDiv, reportContent.firstChild);
          }
        } else {
          const toolbar = card.querySelector('.toolbar');
          if (toolbar && toolbar.nextSibling) {
            card.insertBefore(headerDiv, toolbar.nextSibling);
          } else {
            card.insertBefore(headerDiv, card.firstChild);
          }
        }
      }

      if (!card.querySelector('.print-only-footer')) {
        const footerDiv = document.createElement('div');
        footerDiv.className = 'print-only-footer';
        footerDiv.textContent = 'Demo School Academic Record (Fictional Data) · A4 Portrait Printout';
        card.appendChild(footerDiv);
      }

      if (cfg.id === 'studentView') {
        const legacyPrintBtn = sec.querySelector('button[onclick="window.print()"]');
        if (legacyPrintBtn) {
          legacyPrintBtn.textContent = cfg.btnLabel;
          legacyPrintBtn.removeAttribute('onclick');
          legacyPrintBtn.addEventListener('click', () => printDemoReport('studentView'));
        }
      } else {
        const toolbar = card.querySelector('.toolbar');
        if (toolbar && !toolbar.querySelector('.demo-print-a4-btn')) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'secondary demo-print-a4-btn';
          btn.textContent = cfg.btnLabel;
          btn.addEventListener('click', () => printDemoReport(cfg.id));
          toolbar.appendChild(btn);
        }
      }
    }

    const reportStudentSelect = byId('reportStudent');
    if (reportStudentSelect) {
      reportStudentSelect.addEventListener('change', () => setTimeout(refreshAllVisibleDemoPrintHeaders, 150));
    }
    window.addEventListener('beforeprint', refreshAllVisibleDemoPrintHeaders);
  }

  function enhanceHeaderAndBrandingUI() {
    const header = document.querySelector('#protectedApp header');
    if (header && !byId('demoHeaderSchoolTitle')) {
      const brandSource = header.firstElementChild;
      if (brandSource) {
        brandSource.className = 'demo-header-brand';
        brandSource.innerHTML =
          '<img id="demoHeaderSchoolLogo" class="demo-header-logo hidden" alt="Demo School logo">' +
          '<div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<strong id="demoHeaderSchoolTitle">Demo School (Fictional)</strong>' +
          '<span class="demo-mode-badge">Demo Mode</span>' +
          '</div>' +
          '<small id="demoHeaderSchoolSub">Academic Year 2026 · Isolated Demo Mode (Browser Storage)</small>' +
          '</div>';
      }
    }

    const accountsView = byId('accountsView');
    if (accountsView && !byId('demoSchoolBrandingForm')) {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML =
        '<h2>School Branding &amp; Academic Year (Demo Preview)</h2>' +
        '<p class="muted">Changes are saved only in your browser localStorage and appear immediately in the header and A4 portrait print previews.</p>' +
        '<form id="demoSchoolBrandingForm">' +
        '<div class="grid">' +
        '<div><label for="demoSettingsSchoolName">School name</label><input id="demoSettingsSchoolName" required minlength="2" maxlength="120"></div>' +
        '<div><label for="demoSettingsAcademicYear">Default academic year</label><input id="demoSettingsAcademicYear" type="number" required min="2020" max="2100"></div>' +
        '</div>' +
        '<div style="margin-top:14px">' +
        '<label for="demoSettingsLogoInput">School logo (PNG/JPEG, optional)</label>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
        '<input id="demoSettingsLogoInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="padding:8px;flex:1 1 220px">' +
        '<button type="button" class="secondary" id="demoUseSampleLogoBtn">Use Sample Crest</button>' +
        '</div>' +
        '<div id="demoSettingsLogoBox" class="demo-logo-box hidden">' +
        '<img id="demoSettingsLogoPreview" class="demo-logo-preview" alt="Demo school logo preview">' +
        '<div style="flex:1 1 auto"><strong style="display:block;font-size:13px">Active demo school logo</strong><small id="demoSettingsLogoInfo" class="muted"></small></div>' +
        '<button type="button" class="secondary" id="demoRemoveSettingsLogoBtn" style="padding:7px 12px;font-size:12px">Remove logo</button>' +
        '</div>' +
        '</div>' +
        '<div class="actions">' +
        '<span class="muted">Browser-only demo state · Never touches Google Sheets</span>' +
        '<button type="submit" class="primary" id="demoSaveBrandingBtn">Save demo branding</button>' +
        '</div>' +
        '</form>' +
        '<p id="demoBrandingMsg" class="muted" role="status"></p>';

      const firstCard = accountsView.querySelector('.card');
      if (firstCard) {
        accountsView.insertBefore(card, firstCard);
      } else {
        accountsView.appendChild(card);
      }

      let pendingSettingsLogo = getBranding(store()).logoDataUrl;

      byId('demoSettingsLogoInput').addEventListener('change', async evt => {
        const file = evt.target.files && evt.target.files[0];
        if (!file) return;
        try {
          pendingSettingsLogo = await compressDemoLogoFile(file);
          updateDemoLogoPreview('demoSettings', pendingSettingsLogo);
          byId('demoBrandingMsg').textContent = 'Logo ready. Click "Save demo branding" to apply.';
        } catch (err) {
          byId('demoBrandingMsg').textContent = err.message || 'Invalid logo file.';
        }
      });

      byId('demoUseSampleLogoBtn').addEventListener('click', () => {
        if (typeof window.createDemoSampleLogoDataUrl === 'function') {
          pendingSettingsLogo = window.createDemoSampleLogoDataUrl();
          updateDemoLogoPreview('demoSettings', pendingSettingsLogo);
          byId('demoBrandingMsg').textContent = 'Sample crest loaded. Click "Save demo branding" to apply.';
        }
      });

      byId('demoRemoveSettingsLogoBtn').addEventListener('click', () => {
        pendingSettingsLogo = '';
        byId('demoSettingsLogoInput').value = '';
        updateDemoLogoPreview('demoSettings', '');
        byId('demoBrandingMsg').textContent = 'Logo cleared. Click "Save demo branding" to save.';
      });

      byId('demoSchoolBrandingForm').addEventListener('submit', evt => {
        evt.preventDefault();
        const btn = byId('demoSaveBrandingBtn');
        btn.disabled = true;
        try {
          const updated = api.updateSchoolSettings(
            {
              schoolName: byId('demoSettingsSchoolName').value,
              academicYear: Number(byId('demoSettingsAcademicYear').value),
              logoDataUrl: pendingSettingsLogo
            },
            'demo-demo_admin'
          );
          applyDemoBrandingToDOM(updated, true);
          refreshAllVisibleDemoPrintHeaders();
          byId('demoBrandingMsg').textContent = 'Demo branding saved! Open any report to preview A4 portrait print headers.';
        } catch (err) {
          byId('demoBrandingMsg').textContent = err.message || 'Unable to save branding.';
        } finally {
          btn.disabled = false;
        }
      });
    }
  }

  function enhanceAuthGateAndFirstRunPreview() {
    const authGate = byId('authGate');
    const authForm = byId('authForm');
    if (!authGate || !authForm) return;

    if (!byId('demoAuthSchoolTitle')) {
      const heading = authForm.querySelector('h2');
      if (heading) {
        const brandHeader = document.createElement('div');
        brandHeader.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:8px';
        brandHeader.innerHTML =
          '<img id="demoAuthSchoolLogo" class="demo-header-logo hidden" alt="School logo" style="border:1px solid #e1e8f2">' +
          '<div>' +
          '<h2 id="demoAuthSchoolTitle" style="margin:0">Demo School (Fictional)</h2>' +
          '<small id="demoAuthYearNote" class="muted">Academic Year 2026 · Public Demo</small>' +
          '</div>';
        heading.replaceWith(brandHeader);
      }
    }

    const demoBox = authForm.querySelector('.assign-box');
    if (demoBox && !byId('demoQuickLaunchRow')) {
      const quickRow = document.createElement('div');
      quickRow.id = 'demoQuickLaunchRow';
      quickRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
      quickRow.innerHTML =
        '<button type="button" class="primary" id="demoLaunchAdminBtn" style="padding:9px 14px;font-size:13px">Explore as Demo Admin</button>' +
        '<button type="button" class="secondary" id="demoLaunchTeacherBtn" style="padding:9px 14px;font-size:13px">Explore as Demo Teacher</button>' +
        '<button type="button" class="secondary" id="demoOpenFirstSetupBtn" style="padding:9px 14px;font-size:13px">Preview First-Time Setup</button>';
      demoBox.appendChild(quickRow);

      const safeNote = document.createElement('p');
      safeNote.className = 'muted';
      safeNote.style.cssText = 'margin:10px 0 0;font-size:12px';
      safeNote.textContent = 'Isolated browser state: never connects to Google Sheets or bypasses Apps Script authentication.';
      demoBox.appendChild(safeNote);

      const launchRole = (username, password) => {
        try {
          const data = api.authLogin(username, password);
          if (typeof window.authEnter === 'function') {
            window.authEnter(data);
          }
        } catch (err) {
          const errEl = byId('authError');
          if (errEl) errEl.textContent = err.message || 'Demo login failed.';
        }
      };

      byId('demoLaunchAdminBtn').addEventListener('click', () => launchRole('demo_admin', 'Admin@Demo2026'));
      byId('demoLaunchTeacherBtn').addEventListener('click', () => launchRole('demo_teacher', 'Teacher@Demo2026'));
      byId('demoOpenFirstSetupBtn').addEventListener('click', () => {
        api.previewFirstRunSetup();
        authForm.classList.add('hidden');
        byId('demoFirstAdminForm')?.classList.remove('hidden');
      });
    }

    if (!byId('demoFirstAdminForm')) {
      const setupForm = document.createElement('form');
      setupForm.id = 'demoFirstAdminForm';
      setupForm.className = 'hidden';
      setupForm.style.cssText = 'width:min(500px,100%);background:white;border:1px solid #e1e8f2;border-radius:17px;padding:30px;box-shadow:0 10px 30px #20385b0a';
      setupForm.innerHTML =
        '<div class="eyebrow">Demo Preview · First-time school setup</div>' +
        '<h2 style="margin-top:8px">Initialize Demo School &amp; Admin</h2>' +
        '<p>Preview how a school initializes its name, academic year, logo, and first administrator. Stored only in your browser.</p>' +
        '<label for="demoSetupSchoolName">School name</label>' +
        '<input id="demoSetupSchoolName" required minlength="2" maxlength="120" value="Jaffna Model Demo School">' +
        '<div class="grid" style="margin-top:14px">' +
        '<div><label for="demoSetupAcademicYear">Academic year</label><input id="demoSetupAcademicYear" type="number" required min="2020" max="2100" value="2026"></div>' +
        '<div><label for="demoSetupLogoInput">School logo (optional)</label><input id="demoSetupLogoInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="padding:8px"></div>' +
        '</div>' +
        '<div style="margin-top:8px"><button type="button" class="secondary" id="demoSetupSampleLogoBtn" style="padding:7px 12px;font-size:12px">Use Sample Crest Logo</button></div>' +
        '<div id="demoSetupLogoBox" class="demo-logo-box hidden">' +
        '<img id="demoSetupLogoPreview" class="demo-logo-preview" alt="Setup logo preview">' +
        '<div style="flex:1 1 auto"><strong style="display:block;font-size:13px">Logo ready</strong><small id="demoSetupLogoInfo" class="muted"></small></div>' +
        '<button type="button" class="secondary" id="demoSetupClearLogoBtn" style="padding:7px 12px;font-size:12px">Remove</button>' +
        '</div>' +
        '<label for="demoSetupAdminName" style="margin-top:14px">Administrator full name</label>' +
        '<input id="demoSetupAdminName" required minlength="2" maxlength="100" value="Demo Principal">' +
        '<label for="demoSetupAdminUsername" style="margin-top:14px">Username</label>' +
        '<input id="demoSetupAdminUsername" required minlength="4" maxlength="32" value="demo_principal">' +
        '<label for="demoSetupAdminPassword" style="margin-top:14px">Password (14+ characters)</label>' +
        '<input id="demoSetupAdminPassword" type="password" required minlength="14" maxlength="256" value="DemoAdmin@2026!">' +
        '<div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">' +
        '<button type="submit" class="primary" style="flex:1 1 200px">Complete Demo Setup</button>' +
        '<button type="button" class="secondary" id="demoCancelFirstSetupBtn">Back to Sign in</button>' +
        '</div>' +
        '<p id="demoFirstSetupErr" role="alert" style="color:#a32734"></p>';

      authGate.appendChild(setupForm);

      let setupLogo = '';
      byId('demoSetupLogoInput').addEventListener('change', async evt => {
        const file = evt.target.files && evt.target.files[0];
        if (!file) return;
        try {
          setupLogo = await compressDemoLogoFile(file);
          updateDemoLogoPreview('demoSetup', setupLogo);
        } catch (err) {
          byId('demoFirstSetupErr').textContent = err.message || 'Invalid logo file.';
        }
      });

      byId('demoSetupSampleLogoBtn').addEventListener('click', () => {
        if (typeof window.createDemoSampleLogoDataUrl === 'function') {
          setupLogo = window.createDemoSampleLogoDataUrl();
          updateDemoLogoPreview('demoSetup', setupLogo);
        }
      });

      byId('demoSetupClearLogoBtn').addEventListener('click', () => {
        setupLogo = '';
        byId('demoSetupLogoInput').value = '';
        updateDemoLogoPreview('demoSetup', '');
      });

      byId('demoCancelFirstSetupBtn').addEventListener('click', () => {
        const db = store();
        db.demoSetupCompleted = true;
        DemoStorage.save(db);
        setupForm.classList.add('hidden');
        authForm.classList.remove('hidden');
      });

      setupForm.addEventListener('submit', evt => {
        evt.preventDefault();
        byId('demoFirstSetupErr').textContent = '';
        try {
          const res = api.createFirstAdmin(
            byId('demoSetupAdminName').value,
            byId('demoSetupAdminUsername').value,
            byId('demoSetupAdminPassword').value,
            '',
            byId('demoSetupSchoolName').value,
            Number(byId('demoSetupAcademicYear').value),
            setupLogo
          );
          applyDemoBrandingToDOM(res.schoolSettings, true);
          setupForm.classList.add('hidden');
          authForm.classList.remove('hidden');
          const authUser = byId('authUsername');
          const authPass = byId('authPassword');
          if (authUser) authUser.value = res.username;
          if (authPass) authPass.value = byId('demoSetupAdminPassword').value;
          const errEl = byId('authError');
          if (errEl) {
            errEl.style.color = '#167347';
            errEl.textContent = 'Demo school initialized! Click "Sign in" or use the quick demo buttons.';
          }
        } catch (err) {
          byId('demoFirstSetupErr').textContent = err.message || 'Setup failed.';
        }
      });
    }
  }

  function initDemoUIEnhancements() {
    if (typeof document === 'undefined') return;
    injectDemoStyles();
    enhanceAuthGateAndFirstRunPreview();
    enhanceHeaderAndBrandingUI();
    setupReportPrintChrome();
    applyDemoBrandingToDOM(getBranding(store()), true);

    const status = api.getFirstRunStatus();
    if (status.needsAdminSetup && byId('authForm') && byId('demoFirstAdminForm')) {
      byId('authForm').classList.add('hidden');
      byId('demoFirstAdminForm').classList.remove('hidden');
    }

    if (typeof window.authEnter === 'function' && !window.authEnter.__demoWrapped) {
      const origAuthEnter = window.authEnter;
      window.authEnter = function wrappedAuthEnter(data) {
        origAuthEnter(data);
        applyDemoBrandingToDOM(data?.schoolSettings || getBranding(store()), true);
      };
      window.authEnter.__demoWrapped = true;
    }

    if (typeof window.resetDemoData === 'function' && !window.resetDemoData.__demoWrapped) {
      const origReset = window.resetDemoData;
      window.resetDemoData = function wrappedResetDemoData() {
        origReset();
        setTimeout(() => applyDemoBrandingToDOM(getBranding(store()), true), 80);
      };
      window.resetDemoData.__demoWrapped = true;
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initDemoUIEnhancements);
  }
})();