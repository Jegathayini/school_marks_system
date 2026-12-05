/**
 * SCHOOL ACADEMIC MANAGEMENT SYSTEM
 * File 3 of 7: Analysis.gs
 *
 * MULTI-REGISTER ACADEMIC ANALYSIS
 *
 * Grades 01-05 -> Primary Register (optional)
 * Grades 06-09 -> Junior Register
 * Grades 10-11 -> O/L Register
 * Grades 12-13 -> A/L Register
 *
 * ABSENT RULES:
 * - ABSENT is a valid recorded result.
 * - ABSENT counts as entered.
 * - ABSENT contributes zero to averages.
 * - ABSENT is displayed as AB.
 * - Blank marks remain pending.
 *
 * Dependencies from Code.gs:
 * book_(), getSheetCached_(), readRegister_(), readStudents_(),
 * normalizeGrade_(), yes_(), validateContext_(),
 * appCacheVersion_(), appCacheGetJson_(), appCachePutJson_(),
 * MARKS_SHEET, CACHE_TTL_MARKS_SEC_
 */

/* ========== HELPER FUNCTIONS ========== */

/**
 * Round a number to two decimal places.
 */
function analysisRound_(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Create a unique key for a mark.
 */
function analysisMarkKey_(year, grade, term, studentId, subject) {
  return [
    String(year),
    String(grade),
    String(term),
    String(studentId),
    String(subject)
  ].join('|');
}

/**
 * Read stored marks from Marks_Entries once per execution.
 * No marks are changed.
 */
function analysisReadMarks_() {
  if (typeof execCacheEnsureContainers_ === 'function') {
    execCacheEnsureContainers_();
  } else if (!EXEC_CACHE_.marksRows || typeof EXEC_CACHE_.marksRows !== 'object') {
    EXEC_CACHE_.marksRows = Object.create(null);
  }

  if (Object.prototype.hasOwnProperty.call(EXEC_CACHE_.marksRows, MARKS_SHEET)) {
    return EXEC_CACHE_.marksRows[MARKS_SHEET];
  }

  const sheet = typeof getSheetCached_ === 'function'
    ? getSheetCached_(MARKS_SHEET)
    : book_().getSheetByName(MARKS_SHEET);

  if (!sheet || sheet.getLastRow() < 2) {
    EXEC_CACHE_.marksRows[MARKS_SHEET] = [];
    return [];
  }

  const expectedHeaders = [
    'AcademicYear',
    'Grade',
    'Term',
    'StudentID',
    'StudentName',
    'SubjectGroup',
    'SubjectOption',
    'Marks',
    'UpdatedAt'
  ];

  const allRows = sheet
    .getRange(1, 1, sheet.getLastRow(), expectedHeaders.length)
    .getValues();

  const headers = allRows[0].map(c => String(c == null ? '' : c));
  if (headers.join('|') !== expectedHeaders.join('|')) {
    throw new Error(
      'Unexpected Marks_Entries column structure. ' +
      'Please check the spreadsheet headers.'
    );
  }

  const rows = allRows.slice(1);
  EXEC_CACHE_.marksRows[MARKS_SHEET] = rows;
  return rows;
}

/**
 * Load register, grade students, and saved marks once so callers
 * analyzing multiple terms or students avoid redundant sheet reads.
 */
function analysisLoadGradeContext_(grade) {
  const normalizedGrade = normalizeGrade_(grade);
  if (!normalizedGrade) {
    throw new Error('Invalid grade.');
  }
  const register = readRegister_(normalizedGrade);
  const registeredStudents = readStudents_(register.rows)
    .filter(student => student.grade === normalizedGrade);
  const savedMarks = analysisReadMarks_();

  return {
    grade: normalizedGrade,
    register,
    registeredStudents,
    savedMarks
  };
}

/**
 * Load multiple term analyses using cached results first and loading the
 * spreadsheet at most once for any missing terms.
 */
function analysisLoadTermsCachedOrFresh_(year, grade, termNames, preloadedContext) {
  const list = Array.isArray(termNames) && termNames.length ? termNames : ['Term 1', 'Term 2', 'Term 3'];
  const context = validateContext_(year, grade, list[0] || 'Term 1');
  const results = new Array(list.length);
  const missingIndices = [];

  if (!preloadedContext) {
    const examVer = appCacheVersion_('EXAM');
    for (let i = 0; i < list.length; i++) {
      const cacheKey = 'ANALYSIS_' + context.year + '_' + context.grade + '_' + list[i] + '_' + examVer;
      const cached = appCacheGetJson_(cacheKey);
      if (cached && Array.isArray(cached.students) && Array.isArray(cached.subjects)) {
        results[i] = cached;
      } else {
        missingIndices.push(i);
      }
    }
  } else {
    for (let i = 0; i < list.length; i++) {
      missingIndices.push(i);
    }
  }

  if (missingIndices.length) {
    const ctx = (
      preloadedContext &&
      preloadedContext.grade === context.grade &&
      preloadedContext.register &&
      Array.isArray(preloadedContext.registeredStudents) &&
      Array.isArray(preloadedContext.savedMarks)
    )
      ? preloadedContext
      : analysisLoadGradeContext_(context.grade);

    for (const idx of missingIndices) {
      results[idx] = getAnalysisInternal_(context.year, context.grade, list[idx], ctx);
    }
  }

  return results;
}

/**
 * Get subjects enrolled by one student.
 */
function analysisStudentSubjects_(student, columns) {
  const cols = columns && typeof columns === 'object' ? columns : {};
  const row = student && Array.isArray(student.row) ? student.row : [];
  return Object.keys(cols).filter(subject =>
    yes_(row[cols[subject]])
  );
}

/* ========== MAIN ANALYSIS FUNCTION ========== */

/**
 * Calculate results for one academic context.
 *
 * Optionally accepts preloadedContext from analysisLoadGradeContext_()
 * to eliminate redundant spreadsheet reads across multi-term workflows.
 */
function getAnalysisInternal_(year, grade, term, preloadedContext) {

  /* ========== VALIDATE CONTEXT ========== */

  const context = validateContext_(year, grade, term);
  const examVer = appCacheVersion_('EXAM');
  const cacheKey = 'ANALYSIS_' + context.year + '_' + context.grade + '_' + context.term + '_' + examVer;

  if (!preloadedContext) {
    const cached = appCacheGetJson_(cacheKey);
    if (cached && Array.isArray(cached.students) && Array.isArray(cached.subjects)) {
      return cached;
    }
  }

  /* ========== LOAD REGISTER, STUDENTS & MARKS ========== */

  const usePreloaded = Boolean(
    preloadedContext &&
    preloadedContext.grade === context.grade &&
    preloadedContext.register &&
    Array.isArray(preloadedContext.registeredStudents) &&
    Array.isArray(preloadedContext.savedMarks)
  );

  const register = usePreloaded
    ? preloadedContext.register
    : readRegister_(context.grade);

  const registeredStudents = usePreloaded
    ? preloadedContext.registeredStudents
    : readStudents_(register.rows).filter(
        student => student.grade === context.grade
      );

  const rawSavedMarks = usePreloaded
    ? preloadedContext.savedMarks
    : analysisReadMarks_();
  const savedMarks = Array.isArray(rawSavedMarks) ? rawSavedMarks : [];

  /* ========== STUDENT LOOKUP & SUBJECT ENROLLMENT ========== */

  const studentMap = new Map();
  const enrollmentMap = new Map();
  const enrollmentSetMap = new Map();
  const subjectEnrolledMap = new Map();
  const registerColumns = (register && register.columns && typeof register.columns === 'object')
    ? register.columns
    : {};
  const subjectKeys = Object.keys(registerColumns);

  for (const subject of subjectKeys) {
    subjectEnrolledMap.set(subject, []);
  }

  for (const student of (Array.isArray(registeredStudents) ? registeredStudents : [])) {
    if (!student || !student.id) continue;
    const studentRow = Array.isArray(student.row) ? student.row : [];
    studentMap.set(student.id, student);
    const enrolledList = [];
    const enrolledSet = new Set();
    for (const subject of subjectKeys) {
      if (yes_(studentRow[registerColumns[subject]])) {
        enrolledList.push(subject);
        enrolledSet.add(subject);
        subjectEnrolledMap.get(subject).push(student);
      }
    }
    enrollmentMap.set(student.id, enrolledList);
    enrollmentSetMap.set(student.id, enrolledSet);
  }

  /* ========== MARK VALIDATION ========== */

  const marksMap = new Map();
  const duplicateWarnings = [];
  const invalidWarnings = [];

  for (let i = 0; i < savedMarks.length; i++) {
    const row = savedMarks[i];
    if (!Array.isArray(row)) continue;
    const sheetRow = i + 2;

    const rowYear = Number(row[0]);
    const rowGrade = normalizeGrade_(row[1]);
    const rowTerm = String(row[2] == null ? '' : row[2]).trim();

    if (
      rowYear !== context.year ||
      rowGrade !== context.grade ||
      rowTerm !== context.term
    ) {
      continue;
    }

    const studentId = String(row[3] == null ? '' : row[3]).trim();
    const subject = String(row[6] == null ? '' : row[6]).trim();
    const rawMark = row[7];

    /* ========== STUDENT VALIDATION ========== */

    if (!studentMap.has(studentId)) {
      invalidWarnings.push(
        'Row ' + sheetRow + ': Student ' + studentId +
        ' is not registered in ' + context.grade
      );
      continue;
    }

    /* ========== ENROLLMENT VALIDATION ========== */

    const enrolledSet = enrollmentSetMap.get(studentId);

    if (!enrolledSet || !enrolledSet.has(subject)) {
      invalidWarnings.push(
        'Row ' + sheetRow + ': Student ' + studentId +
        ' is not enrolled in ' + subject
      );
      continue;
    }

    /* ========== VALIDATE MARK OR ABSENT ========== */

    const markText = String(rawMark == null ? '' : rawMark).trim();
    let mark;

    if (
      markText.toUpperCase() === 'ABSENT' ||
      markText.toUpperCase() === 'AB'
    ) {
      mark = 'ABSENT';
    } else {
      if (
        typeof rawMark === 'boolean' ||
        !/^\d+(?:\.\d+)?$/.test(markText)
      ) {
        invalidWarnings.push(
          'Row ' + sheetRow + ': Invalid mark for student ' + studentId
        );
        continue;
      }

      mark = Number(markText);

      if (!Number.isFinite(mark) || mark < 0 || mark > 100) {
        invalidWarnings.push(
          'Row ' + sheetRow + ': Mark must be between 0 and 100'
        );
        continue;
      }
    }

    /* ========== UNIQUE MARK KEY & DUPLICATE DETECTION ========== */

    const key = analysisMarkKey_(
      context.year,
      context.grade,
      context.term,
      studentId,
      subject
    );

    if (marksMap.has(key)) {
      duplicateWarnings.push(
        'Duplicate mark at row ' + sheetRow +
        ' for student ' + studentId + ', subject ' + subject
      );
      // Keep the key in marksMap with null so 2nd, 3rd, ... duplicates remain invalidated.
      marksMap.set(key, null);
      continue;
    }

    marksMap.set(key, mark);
  }

  /* ========== STUDENT PERFORMANCE ========== */

  const studentResults = [];
  let completeCount = 0;
  let classAverageSum = 0;
  let studentsWithAverage = 0;

  for (const student of (Array.isArray(registeredStudents) ? registeredStudents : [])) {
    if (!student || !student.id) continue;
    const expectedSubjects = enrollmentMap.get(student.id) || [];
    const expected = expectedSubjects.length;

    const marks = {};
    const missing = [];
    let totalRecorded = 0;
    let entered = 0;
    let absent = 0;
    let numericCount = 0;

    for (const subject of expectedSubjects) {
      const key = analysisMarkKey_(
        context.year,
        context.grade,
        context.term,
        student.id,
        subject
      );

      const mark = marksMap.get(key);

      if (typeof mark === 'number') {
        marks[subject] = mark;
        totalRecorded += mark;
        entered++;
        numericCount++;
      } else if (mark === 'ABSENT') {
        marks[subject] = 'AB';
        entered++;
        absent++;
      } else {
        missing.push(subject);
      }
    }

    const complete = expected > 0 && entered === expected;

    const average = complete && expected > 0
      ? analysisRound_(totalRecorded / expected)
      : null;

    if (complete) {
      completeCount++;

      if (average !== null) {
        classAverageSum += average;
        studentsWithAverage++;
      }
    }

    studentResults.push({
      id: student.id,
      name: student.name,
      expected,
      entered,
      absent,
      numericCount,
      complete,
      totalRecorded: analysisRound_(totalRecorded),
      average,
      marks,
      missing
    });
  }

  /* ========== SUBJECT PERFORMANCE ========== */

  const subjectResults = [];

  for (const subject of subjectKeys) {
    const enrolledStudents = subjectEnrolledMap.get(subject) || [];
    const enrolled = enrolledStudents.length;

    if (enrolled === 0) {
      continue;
    }

    const values = [];
    let absent = 0;

    for (const student of enrolledStudents) {
      const key = analysisMarkKey_(
        context.year,
        context.grade,
        context.term,
        student.id,
        subject
      );

      const mark = marksMap.get(key);

      if (typeof mark === 'number') {
        values.push(mark);
      } else if (mark === 'ABSENT') {
        absent++;
      }
    }

    const entered = values.length + absent;
    const pending = enrolled - entered;

    const average = entered > 0
      ? analysisRound_(
          values.reduce((sum, mark) => sum + mark, 0) / entered
        )
      : null;

    let highest = null;
    let lowest = null;
    if (entered > 0) {
      let maxVal = absent > 0 ? 0 : -Infinity;
      let minVal = absent > 0 ? 0 : Infinity;
      for (const v of values) {
        if (v > maxVal) maxVal = v;
        if (v < minVal) minVal = v;
      }
      highest = maxVal;
      lowest = minVal;
    }

    subjectResults.push({
      subject,
      enrolled,
      entered,
      absent,
      pending,
      average,
      highest,
      lowest
    });
  }

  /* ========== CLASS AVERAGE ========== */

  const classAverage = studentsWithAverage > 0
    ? analysisRound_(classAverageSum / studentsWithAverage)
    : null;

  const studentCount = studentResults.length;
  const pendingCount = studentCount - completeCount;

  /* ========== RETURN RESULTS ========== */

  const output = {
    year: context.year,
    grade: context.grade,
    term: context.term,
    studentCount,
    completeCount,
    pendingCount,
    classAverage,
    students: studentResults,
    subjects: subjectResults,
    warnings: {
      duplicates: duplicateWarnings,
      invalidOrUnmatched: invalidWarnings
    },
    note:
      'Enrollment is based on the current student register. ' +
      'Historical enrollment snapshots are not yet implemented. ' +
      'ABSENT is displayed as AB and counts as zero in averages. ' +
      'ABSENT counts as entered for submission completion. ' +
      'Blank marks remain pending. ' +
      'Final student and class averages include complete results only. ' +
      'Subject averages use submitted results and may be provisional. ' +
      'A/L averages here are general school averages, not official Z-scores.'
  };

  const ttl = typeof CACHE_TTL_MARKS_SEC_ !== 'undefined' ? CACHE_TTL_MARKS_SEC_ : 120;
  appCachePutJson_(cacheKey, output, ttl);
  return output;
}

/* ========== TEST FUNCTIONS ========== */

function testAnalysis_() {
  const result = getAnalysisInternal_(2026, 'Grade 06', 'Term 1');

  Logger.log(
    JSON.stringify({
      year: result.year,
      grade: result.grade,
      term: result.term,
      studentCount: result.studentCount,
      completeCount: result.completeCount,
      pendingCount: result.pendingCount,
      classAverage: result.classAverage,
      subjects: result.subjects.length,
      warnings: result.warnings
    })
  );
}

function testAnalysisGrade11_() {
  const result = getAnalysisInternal_(2026, 'Grade 11', 'Term 1');

  Logger.log(
    JSON.stringify({
      grade: result.grade,
      studentCount: result.studentCount,
      completeCount: result.completeCount,
      classAverage: result.classAverage,
      subjects: result.subjects.length,
      warnings: result.warnings
    }, null, 2)
  );
}

function testAnalysisGrade12_() {
  const result = getAnalysisInternal_(2026, 'Grade 12', 'Term 1');

  Logger.log(
    JSON.stringify({
      grade: result.grade,
      studentCount: result.studentCount,
      completeCount: result.completeCount,
      classAverage: result.classAverage,
      subjects: result.subjects.length,
      warnings: result.warnings
    }, null, 2)
  );
}

function testAnalysisGrade13_() {
  const result = getAnalysisInternal_(2026, 'Grade 13', 'Term 1');

  Logger.log(
    JSON.stringify({
      grade: result.grade,
      studentCount: result.studentCount,
      completeCount: result.completeCount,
      classAverage: result.classAverage,
      subjects: result.subjects.length,
      warnings: result.warnings
    }, null, 2)
  );
}