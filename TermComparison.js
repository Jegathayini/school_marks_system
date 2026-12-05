/**
 * SCHOOL ACADEMIC MANAGEMENT SYSTEM
 * File 6 of 7: TermComparison.gs
 *
 * MULTI-REGISTER TERM COMPARISON
 *
 * Grades 01-05 -> Primary Register (optional)
 * Grades 06-09 -> Junior Register
 * Grades 10-11 -> O/L Register
 * Grades 12-13 -> A/L Register
 *
 * Compares academic performance across Term 1, Term 2, and Term 3.
 *
 * ABSENT RULES:
 * - ABSENT counts as entered.
 * - ABSENT contributes zero to averages.
 * - ABSENT is not considered pending.
 * - Missing marks remain pending.
 *
 * Dependencies:
 * - getAnalysisInternal_(), analysisLoadTermsCachedOrFresh_() from Analysis.gs
 * - validateContext_() from Code.gs
 */

/* ========== TERM CONFIGURATION ========== */

const COMPARISON_TERMS = [
  'Term 1',
  'Term 2',
  'Term 3'
];

/* ========== HELPER FUNCTIONS ========== */

/**
 * Round numeric values to two decimal places.
 * Preserve null for unavailable averages.
 */
function comparisonRound_(value) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value))
  ) {
    return null;
  }

  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/* ========== MAIN TERM COMPARISON ========== */

/**
 * Compare all three terms for a grade using cached analyses or a single spreadsheet read.
 * Optionally accepts preloadedContext from analysisLoadGradeContext_().
 */
function getTermComparisonInternal_(year, grade, preloadedContext) {
  const context = validateContext_(year, grade, 'Term 1');
  const cacheKey = 'TERM_COMP_' + context.year + '_' + context.grade + '_' + appCacheVersion_('EXAM');

  if (!preloadedContext) {
    const cached = appCacheGetJson_(cacheKey);
    if (cached && Array.isArray(cached.terms) && Array.isArray(cached.subjects)) {
      return cached;
    }
  }

  const rawAnalyses = analysisLoadTermsCachedOrFresh_(
    context.year,
    context.grade,
    COMPARISON_TERMS,
    preloadedContext
  );
  const analyses = Array.isArray(rawAnalyses) ? rawAnalyses : [];

  const studentCount = (analyses[0] && Number(analyses[0].studentCount || 0)) || 0;

  /* ========== TERM-LEVEL STATISTICS ========== */

  const termResults = analyses.map((analysis, idx) => {
    const safeAnalysis = analysis && typeof analysis === 'object'
      ? analysis
      : { term: COMPARISON_TERMS[idx] || ('Term ' + (idx + 1)), classAverage: null, completeCount: 0, pendingCount: 0, students: [], subjects: [] };
    const studentList = Array.isArray(safeAnalysis.students) ? safeAnalysis.students : [];

    const expected = studentList.reduce(
      (total, student) => total + Number((student && student.expected) || 0),
      0
    );

    const entered = studentList.reduce(
      (total, student) => total + Number((student && student.entered) || 0),
      0
    );

    const absent = studentList.reduce(
      (total, student) => total + Number((student && student.absent) || 0),
      0
    );

    const numeric = Math.max(0, entered - absent);
    const missing = Math.max(0, expected - entered);
    const complete = expected > 0 && missing === 0;

    const completionPercentage = expected > 0
      ? comparisonRound_((entered / expected) * 100)
      : 0;

    return {
      term: safeAnalysis.term,
      classAverage: safeAnalysis.classAverage ?? null,
      expected,
      entered,
      absent,
      numeric,
      missing,
      completeStudents: Number(safeAnalysis.completeCount || 0),
      incompleteStudents: Number(safeAnalysis.pendingCount || 0),
      completionPercentage,
      complete
    };
  });

  /* ========== COLLECT SUBJECT NAMES ========== */

  const subjectNames = new Set();
  const subjectsByTerm = analyses.map(analysis => {
    const map = new Map();
    const subjectList = analysis && Array.isArray(analysis.subjects) ? analysis.subjects : [];
    for (const subject of subjectList) {
      if (!subject || !subject.subject) continue;
      subjectNames.add(subject.subject);
      map.set(subject.subject, subject);
    }
    return map;
  });

  /* ========== SUBJECT-LEVEL COMPARISON ========== */

  const subjectResults = [];

  for (const subjectName of subjectNames) {
    const termData = analyses.map((analysis, idx) => {
      const termLabel = (analysis && analysis.term) || COMPARISON_TERMS[idx] || ('Term ' + (idx + 1));
      const subject = subjectsByTerm[idx].get(subjectName);

      if (!subject) {
        return {
          term: termLabel,
          average: null,
          expected: 0,
          entered: 0,
          absent: 0,
          numeric: 0,
          missing: 0,
          highest: null,
          lowest: null,
          complete: false
        };
      }

      const expected = Number(subject.enrolled || 0);
      const entered = Number(subject.entered || 0);
      const absent = Number(subject.absent || 0);
      const numeric = Math.max(0, entered - absent);
      const missing = Math.max(0, expected - entered);
      const complete = expected > 0 && missing === 0;

      return {
        term: termLabel,
        average: subject.average ?? null,
        expected,
        entered,
        absent,
        numeric,
        missing,
        highest: subject.highest ?? null,
        lowest: subject.lowest ?? null,
        complete
      };
    });

    subjectResults.push({
      subject: subjectName,
      terms: termData
    });
  }

  /* ========== CLASS AVERAGE COMPARISON ========== */

  const averageComparison = termResults.map(term => ({
    term: term.term,
    average: term.classAverage,
    complete: term.complete,
    completeStudents: term.completeStudents
  }));

  /* ========== PERFORMANCE CHANGES ========== */

  const changes = [];

  for (let i = 1; i < termResults.length; i++) {
    const previous = termResults[i - 1];
    const current = termResults[i];

    if (
      previous.complete &&
      current.complete &&
      previous.classAverage !== null &&
      previous.classAverage !== undefined &&
      current.classAverage !== null &&
      current.classAverage !== undefined
    ) {
      const difference = comparisonRound_(
        current.classAverage - previous.classAverage
      );

      changes.push({
        from: previous.term,
        to: current.term,
        difference,
        direction: difference > 0
          ? 'improved'
          : difference < 0
            ? 'declined'
            : 'unchanged'
      });
    } else {
      changes.push({
        from: previous.term,
        to: current.term,
        difference: null,
        direction: 'incomplete'
      });
    }
  }

  /* ========== RETURN COMPARISON DATA ========== */

  const output = {
    year: context.year,
    grade: context.grade,
    studentCount,
    terms: termResults,
    subjects: subjectResults,
    averageComparison,
    changes,
    note:
      'Missing marks are not treated as zero. ' +
      'ABSENT counts as a submitted result and contributes ' +
      'zero to averages. ' +
      'Class averages include students with complete results. ' +
      'Subject averages include recorded numeric and ABSENT results ' +
      'and may be provisional while submissions are incomplete. ' +
      'Performance changes are calculated only when both compared ' +
      'terms have fully completed submissions. ' +
      'Historical enrollment snapshots are not yet implemented.'
  };

  const ttl = typeof CACHE_TTL_MARKS_SEC_ !== 'undefined' ? CACHE_TTL_MARKS_SEC_ : 120;
  appCachePutJson_(cacheKey, output, ttl);
  return output;
}

/* ========== INDIVIDUAL SUBJECT COMPARISON ========== */

function getSubjectTermComparisonInternal_(year, grade, subject, preloadedContext) {
  const comparison = getTermComparisonInternal_(year, grade, preloadedContext);
  const subjectName = String(subject || '').trim();

  if (!subjectName) {
    throw new Error('Please select a subject.');
  }

  const result = ((comparison && Array.isArray(comparison.subjects)) ? comparison.subjects : []).find(
    item => item.subject === subjectName
  );

  if (!result) {
    throw new Error('No enrolled students found for subject: ' + subjectName);
  }

  return {
    year: comparison.year,
    grade: comparison.grade,
    subject: subjectName,
    terms: result.terms,
    note:
      'ABSENT counts as entered and contributes zero ' +
      'to the subject average. ' +
      'Missing marks remain pending. ' +
      'A term is complete when every enrolled student ' +
      'has a recorded result.'
  };
}

/* ========== TEST FUNCTIONS ========== */

function testTermComparisonForGrade_(year, grade) {
  const result = getTermComparisonInternal_(year, grade);

  Logger.log('===== TERM COMPARISON TEST =====');
  Logger.log('Year: ' + result.year);
  Logger.log('Grade: ' + result.grade);
  Logger.log('Students: ' + result.studentCount);

  for (const term of result.terms) {
    Logger.log(
      JSON.stringify({
        term: term.term,
        classAverage: term.classAverage,
        entered: term.entered,
        expected: term.expected,
        numeric: term.numeric,
        absent: term.absent,
        missing: term.missing,
        completeStudents: term.completeStudents,
        completionPercentage: term.completionPercentage
      })
    );
  }

  Logger.log('Subjects: ' + result.subjects.length);
  Logger.log('Changes: ' + JSON.stringify(result.changes));
  Logger.log('Term comparison test completed for ' + result.grade);
}

function testTermComparison_() {
  testTermComparisonForGrade_(2026, 'Grade 06');
}

function testTermComparisonGrade11_() {
  testTermComparisonForGrade_(2026, 'Grade 11');
}

function testTermComparisonGrade12_() {
  testTermComparisonForGrade_(2026, 'Grade 12');
}

function testTermComparisonGrade13_() {
  testTermComparisonForGrade_(2026, 'Grade 13');
}