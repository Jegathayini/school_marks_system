/**
 * SCHOOL ACADEMIC MANAGEMENT SYSTEM
 * File 1 of 7: Code.gs
 *
 * Multi-register Google Sheets-bound Apps Script backend.
 *
 * Register 1: Grades 01 to 05
 * Register 2: Grades 06 to 09
 * Register 3: Grades 10 to 11
 * Register 4: Grades 12 to 13 (GCE A/L)
 *
 * All grades use:
 * - One web application
 * - One Marks_Entries sheet (Term Exams)
 * - One SBA_Entries sheet (School-Based Assessment)
 * - One Marks_Audit sheet (background edit accountability log)
 *
 * Each register must contain:
 * Row 1: Main headings
 * Row 2: Subject/option headings
 * Column A: Student ID
 * Column B: Student Name
 * Column C: Grade
 * Column D onward: Yes/No subject selections
 *
 * ABSENT is stored as "ABSENT".
 */

/* ========== REGISTER CONFIGURATION ========== */

const REGISTER_CONFIG = [
  {
    sheetName: 'Grade 01 to 05',
    grades: [
      'Grade 01',
      'Grade 02',
      'Grade 03',
      'Grade 04',
      'Grade 05'
    ]
  },
  {
    sheetName: 'Grade 06 to 09',
    grades: [
      'Grade 06',
      'Grade 07',
      'Grade 08',
      'Grade 09'
    ]
  },
  {
    sheetName: 'Grade 10 to 11',
    grades: [
      'Grade 10',
      'Grade 11'
    ]
  },
  {
    sheetName: 'Grade 12 to 13',
    grades: [
      'Grade 12',
      'Grade 13'
    ]
  }
];

/*
 * Compatibility constant.
 */
const REGISTER_SHEET = 'Grade 06 to 09';

/* ========== MARKS CONFIGURATION ========== */

const MARKS_SHEET = 'Marks_Entries';
const SBA_SHEET = 'SBA_Entries';
const MARKS_AUDIT_SHEET = 'Marks_Audit';

const RELIGION = [
  'Hinduism',
  'RC',
  'NonRC'
];

const AESTHETIC = [
  'Music',
  'Dance',
  'Drama',
  'Art'
];

const MARKS_HEADERS = [
  'AcademicYear',
  'Grade',
  'Term',
  'StudentID',
  'StudentName',
  'SubjectGroup',
  'SubjectOption',
  'Marks',
  'UpdatedAt',
  'SubmittedBy'
];

const MARKS_AUDIT_HEADERS = [
  'Timestamp',
  'Username',
  'Role',
  'AssessmentType',
  'AcademicYear',
  'Grade',
  'Term',
  'StudentID',
  'StudentName',
  'Subject',
  'Action',
  'OldMark',
  'NewMark'
];

/* ========== SCHOOL BRANDING CONFIGURATION ========== */

const SCHOOL_DEFAULT_NAME_ = 'School Academic Management';
const SCHOOL_NAME_PROP_ = 'SCHOOL_NAME';
const SCHOOL_YEAR_PROP_ = 'SCHOOL_ACADEMIC_YEAR';
const SCHOOL_LOGO_CHUNKS_PROP_ = 'SCHOOL_LOGO_CHUNKS';
const SCHOOL_LOGO_CHUNK_PREFIX_ = 'SCHOOL_LOGO_CHUNK_';
const SCHOOL_LOGO_CHUNK_SIZE_ = 8000;
const SCHOOL_LOGO_MAX_CHARS_ = 32000;
const SCHOOL_LOGO_MAX_CHUNKS_ = 6;

/* ========== EXECUTION & CACHE SERVICE HELPERS ========== */

const EXEC_CACHE_ = Object.create(null);
const CACHE_TTL_DATA_ = 120;
const CACHE_TTL_AUTH_ = 120;
const APP_CACHE_TTL_ = 120;
const CACHE_TTL_SECONDS_ = 120;
const CACHE_TTL_MARKS_SEC_ = 120;
const CACHE_TTL_SETUP_SEC_ = 120;
const CACHE_TTL_AUTH_SEC_ = 120;
const APP_CACHE_VERSION_KEY_ = 'APP_CACHE_VER';
const APP_CACHE_PROP_PREFIX_ = 'APP_CACHE_VER_';

function execCacheEnsureContainers_() {
  if (!EXEC_CACHE_.marksRows || typeof EXEC_CACHE_.marksRows !== 'object') {
    EXEC_CACHE_.marksRows = Object.create(null);
  }
  if (!EXEC_CACHE_.sheets || typeof EXEC_CACHE_.sheets !== 'object') {
    EXEC_CACHE_.sheets = Object.create(null);
  }
  if (!EXEC_CACHE_.validatedSheets || typeof EXEC_CACHE_.validatedSheets !== 'object') {
    EXEC_CACHE_.validatedSheets = Object.create(null);
  }
  if (!Object.prototype.hasOwnProperty.call(EXEC_CACHE_, 'teacherAssignments')) {
    EXEC_CACHE_.teacherAssignments = null;
  }
  return EXEC_CACHE_;
}

execCacheEnsureContainers_();

function execCacheGet_(key) {
  return Object.prototype.hasOwnProperty.call(EXEC_CACHE_, key)
    ? EXEC_CACHE_[key]
    : undefined;
}

function execCacheSet_(key, value) {
  EXEC_CACHE_[key] = value;
  return value;
}

function execCacheDelete_(key) {
  delete EXEC_CACHE_[key];
}

function execCacheHas_(key) {
  return Object.prototype.hasOwnProperty.call(EXEC_CACHE_, key);
}

function execCacheClear_() {
  for (const k of Object.keys(EXEC_CACHE_)) {
    delete EXEC_CACHE_[k];
  }
  execCacheEnsureContainers_();
}

function execCacheMemo_(key, loaderFn) {
  const existing = execCacheGet_(key);
  if (existing !== undefined) return existing;
  const computed = typeof loaderFn === 'function' ? loaderFn() : undefined;
  return execCacheSet_(key, computed);
}

function scriptCache_() {
  try {
    return typeof CacheService !== 'undefined' && CacheService.getScriptCache
      ? CacheService.getScriptCache()
      : null;
  } catch (e) {
    return null;
  }
}

function scriptProps_() {
  return PropertiesService.getScriptProperties();
}

function cacheDataVersion_() {
  const mem = execCacheGet_('ver:data');
  if (mem !== undefined) return mem;
  const cache = scriptCache_();
  let ver = cache ? cache.get('DATA_VER') : null;
  if (!ver) {
    try {
      ver = scriptProps_().getProperty('DATA_CACHE_VER') || '1';
    } catch (e) {
      ver = '1';
    }
    if (cache) {
      try { cache.put('DATA_VER', ver, 21600); } catch (e) {}
    }
  }
  return execCacheSet_('ver:data', ver);
}

function cacheBumpDataVersion_() {
  const next = String(Date.now()) + '_' + Math.floor(Math.random() * 10000);
  try { scriptProps_().setProperty('DATA_CACHE_VER', next); } catch (e) {}
  const cache = scriptCache_();
  if (cache) {
    try { cache.put('DATA_VER', next, 21600); } catch (e) {}
  }
  execCacheSet_('ver:data', next);
  for (const k of Object.keys(EXEC_CACHE_)) {
    if (
      k !== 'book' &&
      k !== 'ver:data' &&
      k !== 'ver:auth' &&
      k !== 'sheets' &&
      k !== 'validatedSheets' &&
      k !== 'teacherAssignments'
    ) {
      delete EXEC_CACHE_[k];
    }
  }
  EXEC_CACHE_.marksRows = Object.create(null);
  execCacheEnsureContainers_();
  return next;
}

function cacheAuthVersion_() {
  const mem = execCacheGet_('ver:auth');
  if (mem !== undefined) return mem;
  const cache = scriptCache_();
  let ver = cache ? cache.get('AUTH_VER') : null;
  if (!ver) {
    try {
      ver = scriptProps_().getProperty('AUTH_CACHE_VER') || '1';
    } catch (e) {
      ver = '1';
    }
    if (cache) {
      try { cache.put('AUTH_VER', ver, 21600); } catch (e) {}
    }
  }
  return execCacheSet_('ver:auth', ver);
}

function cacheBumpAuthVersion_() {
  const next = String(Date.now()) + '_' + Math.floor(Math.random() * 10000);
  try { scriptProps_().setProperty('AUTH_CACHE_VER', next); } catch (e) {}
  const cache = scriptCache_();
  if (cache) {
    try { cache.put('AUTH_VER', next, 21600); } catch (e) {}
  }
  execCacheSet_('ver:auth', next);
  for (const k of Object.keys(EXEC_CACHE_)) {
    if (k.startsWith('auth:') || k.startsWith('app:auth') || k.startsWith('app:TEACHER_ASSIGN_')) {
      delete EXEC_CACHE_[k];
    }
  }
  EXEC_CACHE_.teacherAssignments = null;
  execCacheEnsureContainers_();
  return next;
}

function isAuthCacheNamespace_(namespace) {
  const ns = String(namespace || '').trim().toLowerCase();
  return ns === 'auth' || ns === 'staff' || ns === 'users' || ns === 'teachers' || ns === 'assign' || ns === 'assignments' || ns === 'first_run';
}

function isDataCacheNamespace_(namespace) {
  const ns = String(namespace || '').trim().toLowerCase();
  return !ns ||
    ns === 'data' ||
    ns === 'exam' ||
    ns === 'marks' ||
    ns === 'sba' ||
    ns === 'reg' ||
    ns === 'register' ||
    ns === 'registers' ||
    ns === 'setup' ||
    ns === 'branding' ||
    ns === 'analysis' ||
    ns === 'reports' ||
    ns === 'student' ||
    ns === 'term' ||
    ns === 'dashboard' ||
    ns === 'audit';
}

function appCacheVersion_(namespace) {
  const ns = String(namespace || '').trim().toLowerCase();
  if (isAuthCacheNamespace_(ns)) {
    return cacheAuthVersion_();
  }
  if (isDataCacheNamespace_(ns)) {
    return cacheDataVersion_();
  }
  const memKey = 'ver:custom:' + ns;
  const mem = execCacheGet_(memKey);
  if (mem !== undefined) return mem;
  const cache = scriptCache_();
  const key = APP_CACHE_PROP_PREFIX_ + ns.replace(/[^a-z0-9_]/g, '_').toUpperCase();
  let ver = cache ? cache.get(key) : null;
  if (!ver) {
    try {
      ver = scriptProps_().getProperty(key) || '1';
    } catch (e) {
      ver = '1';
    }
    if (cache) {
      try { cache.put(key, ver, 21600); } catch (e) {}
    }
  }
  return execCacheSet_(memKey, ver);
}

function appCacheBumpVersion_(namespace) {
  const ns = String(namespace || '').trim().toLowerCase();
  if (!ns || ns === 'all' || ns === '*') {
    const dataVer = cacheBumpDataVersion_();
    cacheBumpAuthVersion_();
    for (const k of Object.keys(EXEC_CACHE_)) {
      if (k.startsWith('ver:custom:') || k.startsWith('app:')) {
        delete EXEC_CACHE_[k];
      }
    }
    execCacheEnsureContainers_();
    return dataVer;
  }
  if (isAuthCacheNamespace_(ns)) {
    return cacheBumpAuthVersion_();
  }
  if (isDataCacheNamespace_(ns)) {
    return cacheBumpDataVersion_();
  }
  const next = String(Date.now()) + '_' + Math.floor(Math.random() * 10000);
  const key = APP_CACHE_PROP_PREFIX_ + ns.replace(/[^a-z0-9_]/g, '_').toUpperCase();
  try { scriptProps_().setProperty(key, next); } catch (e) {}
  const cache = scriptCache_();
  if (cache) {
    try { cache.put(key, next, 21600); } catch (e) {}
  }
  execCacheSet_('ver:custom:' + ns, next);
  for (const k of Object.keys(EXEC_CACHE_)) {
    if (k.startsWith('app:' + ns)) {
      delete EXEC_CACHE_[k];
    }
  }
  return next;
}

function appCacheBump_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function bumpAppCacheVersion_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function appBumpCacheVersion_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function cacheBumpVersion_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function invalidateAppCache_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function appCacheInvalidate_(namespace) {
  return appCacheBumpVersion_(namespace);
}

function appCacheClear_(namespace) {
  return appCacheBumpVersion_(namespace || 'all');
}

function clearAppCache_(namespace) {
  return appCacheBumpVersion_(namespace || 'all');
}

function appCacheSafeKey_(rawKey) {
  const text = String(rawKey == null ? '' : rawKey);
  if (text.length <= 220) return text;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2))
    .join('');
  return text.slice(0, 150) + '_' + digest.slice(0, 40);
}

function appCacheKey_() {
  const parts = Array.prototype.slice.call(arguments)
    .filter(p => p !== undefined && p !== null && String(p) !== '')
    .map(p => String(p).trim());
  const raw = 'APP_V' + appCacheVersion_() + '_' + parts.join('|');
  return appCacheSafeKey_(raw);
}

function cacheGetJson_(key) {
  const cache = scriptCache_();
  if (!cache) return null;
  try {
    const raw = cache.get(appCacheSafeKey_(key));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function cachePutJson_(key, value, ttlSeconds) {
  const cache = scriptCache_();
  if (!cache || value === undefined) return;
  try {
    const raw = JSON.stringify(value);
    if (raw.length <= 95000) {
      cache.put(appCacheSafeKey_(key), raw, ttlSeconds || CACHE_TTL_DATA_);
    }
  } catch (e) {}
}

function appCacheGet_(key) {
  const safeKey = appCacheSafeKey_(key);
  const memKey = 'app:' + safeKey;
  const mem = execCacheGet_(memKey);
  if (mem !== undefined) return mem;
  const cache = scriptCache_();
  if (!cache) return null;
  try {
    const raw = cache.get(safeKey);
    if (raw === null || raw === undefined) return null;
    try {
      return execCacheSet_(memKey, JSON.parse(raw));
    } catch (parseErr) {
      return execCacheSet_(memKey, raw);
    }
  } catch (e) {
    return null;
  }
}

function appCachePut_(key, value, ttlSeconds) {
  if (value === undefined) return;
  const safeKey = appCacheSafeKey_(key);
  execCacheSet_('app:' + safeKey, value);
  cachePutJson_(safeKey, value, ttlSeconds || APP_CACHE_TTL_);
}

function appCacheGetJson_(key) {
  const safeKey = appCacheSafeKey_(key);
  const memKey = 'app:' + safeKey;
  const mem = execCacheGet_(memKey);
  if (mem !== undefined) return mem;
  const val = cacheGetJson_(safeKey);
  if (val !== null) execCacheSet_(memKey, val);
  return val;
}

function appCachePutJson_(key, value, ttlSeconds) {
  if (value === undefined) return;
  const safeKey = appCacheSafeKey_(key);
  execCacheSet_('app:' + safeKey, value);
  cachePutJson_(safeKey, value, ttlSeconds || APP_CACHE_TTL_);
}

function appCacheRemove_(key) {
  const safeKey = appCacheSafeKey_(key);
  execCacheDelete_('app:' + safeKey);
  const cache = scriptCache_();
  if (cache) {
    try { cache.remove(safeKey); } catch (e) {}
  }
}

function appCacheDelete_(key) {
  appCacheRemove_(key);
}

function cacheGet_(key) {
  return appCacheGet_(key);
}

function cachePut_(key, value, ttlSeconds) {
  appCachePut_(key, value, ttlSeconds);
}

function cacheRemove_(key) {
  appCacheRemove_(key);
}

function cacheDelete_(key) {
  appCacheRemove_(key);
}

function getSheetCached_(sheetName) {
  execCacheEnsureContainers_();
  if (!sheetName) return null;
  if (Object.prototype.hasOwnProperty.call(EXEC_CACHE_.sheets, sheetName)) {
    return EXEC_CACHE_.sheets[sheetName];
  }
  const sheet = book_().getSheetByName(sheetName);
  EXEC_CACHE_.sheets[sheetName] = sheet || null;
  return EXEC_CACHE_.sheets[sheetName];
}

function getSheetDataCached_(sheetName, forceFresh) {
  const ver = cacheDataVersion_();
  const memKey = 'sheet:' + sheetName;
  if (!forceFresh) {
    const mem = execCacheGet_(memKey);
    if (mem !== undefined) return mem;
  }
  const sheet = getSheetCached_(sheetName);
  if (!sheet) {
    return execCacheSet_(memKey, null);
  }
  const cacheKey = appCacheSafeKey_('SH_' + ver + '_' + sheetName);
  if (!forceFresh) {
    const cached = cacheGetJson_(cacheKey);
    if (cached !== null) {
      return execCacheSet_(memKey, cached);
    }
  }
  const rows = sheet.getDataRange().getDisplayValues();
  cachePutJson_(cacheKey, rows, CACHE_TTL_DATA_);
  return execCacheSet_(memKey, rows);
}

/* ========== SCHOOL BRANDING & YEAR SETTINGS ========== */

function validateSchoolName_(value, required) {
  if (typeof value !== 'string' && value != null) {
    throw new Error('School name must be text.');
  }
  const text = String(value == null ? '' : value).trim();
  if (!text) {
    if (required) {
      throw new Error('School name is required.');
    }
    return '';
  }
  if (text.length < 2 || text.length > 120) {
    throw new Error('School name must be 2–120 characters.');
  }
  if (/^[=+\-@]/.test(text) || /[\x00-\x1f\x7f]/.test(text)) {
    throw new Error('School name contains unsupported characters.');
  }
  return text;
}

function normalizeSchoolAcademicYear_(value, required) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) {
    if (required) {
      throw new Error('Academic year is required (2020–2100).');
    }
    return new Date().getFullYear();
  }
  const y = Number(raw);
  if (!Number.isInteger(y) || y < 2020 || y > 2100) {
    throw new Error('Academic year must be a valid 4-digit year (2020–2100).');
  }
  return y;
}

function validateSchoolLogoDataUrl_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') {
    throw new Error('Invalid school logo format.');
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('School logo must be a PNG or JPEG image.');
  }
  const mimeSub = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase();
  const normalized = 'data:image/' + mimeSub + ';base64,' + match[2];
  if (normalized.length > SCHOOL_LOGO_MAX_CHARS_) {
    throw new Error(
      'Compressed school logo exceeds safe Apps Script storage limit (' +
      Math.round(SCHOOL_LOGO_MAX_CHARS_ / 1024) +
      ' KB). Please choose a smaller image.'
    );
  }
  return normalized;
}

function getSchoolBrandingInternal_() {
  const mem = execCacheGet_('school:branding');
  if (mem !== undefined) return mem;

  const ver = cacheDataVersion_();
  const cacheKey = 'BRAND_' + ver;
  const cached = cacheGetJson_(cacheKey);
  if (cached && typeof cached === 'object') {
    return execCacheSet_('school:branding', cached);
  }

  const all = scriptProps_().getProperties();
  const rawName = String(all[SCHOOL_NAME_PROP_] || '').trim();
  const schoolName = rawName || SCHOOL_DEFAULT_NAME_;

  const rawYear = Number(all[SCHOOL_YEAR_PROP_]);
  const academicYear = Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100
    ? rawYear
    : new Date().getFullYear();

  const chunkCount = Math.max(0, Math.min(SCHOOL_LOGO_MAX_CHUNKS_, Number(all[SCHOOL_LOGO_CHUNKS_PROP_] || 0) || 0));
  let logoDataUrl = '';
  if (chunkCount > 0) {
    let combined = '';
    let validChunks = true;
    for (let i = 0; i < chunkCount; i++) {
      const part = all[SCHOOL_LOGO_CHUNK_PREFIX_ + i];
      if (typeof part !== 'string' || !part) {
        validChunks = false;
        break;
      }
      combined += part;
    }
    if (validChunks && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/i.test(combined)) {
      logoDataUrl = combined;
    }
  }

  const result = {
    schoolName,
    academicYear,
    logoDataUrl,
    hasLogo: Boolean(logoDataUrl),
    isConfigured: Boolean(rawName)
  };

  cachePutJson_(cacheKey, result, CACHE_TTL_DATA_);
  return execCacheSet_('school:branding', result);
}

function saveSchoolBrandingInternal_(schoolName, academicYear, logoDataUrl, options) {
  const opts = options || {};
  let validName = validateSchoolName_(schoolName, !opts.allowFallbackName);
  if (!validName) {
    validName = SCHOOL_DEFAULT_NAME_;
  }
  const validYear = normalizeSchoolAcademicYear_(academicYear, false);
  const validLogo = validateSchoolLogoDataUrl_(logoDataUrl);

  const props = scriptProps_();
  const prevChunks = Math.max(0, Math.min(SCHOOL_LOGO_MAX_CHUNKS_ + 4, Number(props.getProperty(SCHOOL_LOGO_CHUNKS_PROP_) || 0) || 0));

  const newChunks = [];
  if (validLogo) {
    for (let offset = 0; offset < validLogo.length; offset += SCHOOL_LOGO_CHUNK_SIZE_) {
      newChunks.push(validLogo.slice(offset, offset + SCHOOL_LOGO_CHUNK_SIZE_));
    }
    if (newChunks.length > SCHOOL_LOGO_MAX_CHUNKS_) {
      throw new Error('School logo exceeds maximum allowed chunk count.');
    }
  }

  const toSet = {};
  toSet[SCHOOL_NAME_PROP_] = validName;
  toSet[SCHOOL_YEAR_PROP_] = String(validYear);
  toSet[SCHOOL_LOGO_CHUNKS_PROP_] = String(newChunks.length);
  for (let i = 0; i < newChunks.length; i++) {
    toSet[SCHOOL_LOGO_CHUNK_PREFIX_ + i] = newChunks[i];
  }

  props.setProperties(toSet, false);

  for (let i = newChunks.length; i < prevChunks; i++) {
    try {
      props.deleteProperty(SCHOOL_LOGO_CHUNK_PREFIX_ + i);
    } catch (e) {}
  }

  execCacheDelete_('school:branding');
  cacheBumpDataVersion_();
  return getSchoolBrandingInternal_();
}

/* ========== WEB APPLICATION ========== */

function doGet() {
  let title = 'School Academic Management';
  try {
    const branding = getSchoolBrandingInternal_();
    if (branding && branding.schoolName) {
      title = branding.schoolName;
    }
  } catch (e) {}
  return HtmlService
    .createTemplateFromFile('Index')
    .evaluate()
    .setTitle(title)
    .addMetaTag(
      'viewport',
      'width=device-width, initial-scale=1'
    );
}

function include_(filename) {
  return HtmlService
    .createHtmlOutputFromFile(filename)
    .getContent();
}

/* ========== SPREADSHEET CONNECTION ========== */

function book_() {
  const mem = execCacheGet_('book');
  if (mem) return mem;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Spreadsheet connection unavailable. ' +
      'Open Apps Script through Extensions ' +
      'in the Google Sheet.'
    );
  }
  return execCacheSet_('book', ss);
}

/* ========== DATA HELPERS ========== */

/**
 * Convert grade values into a consistent format.
 *
 * Examples:
 * 6        -> Grade 06
 * 06       -> Grade 06
 * Grade 6  -> Grade 06
 * Grade 10 -> Grade 10
 * Grade 13 -> Grade 13
 */
function normalizeGrade_(value) {
  const text = String(
    value == null ? '' : value
  ).trim();

  const match = text.match(
    /^(?:grade\s*)?0?(\d{1,2})$/i
  );

  return match
    ? 'Grade ' +
      String(Number(match[1])).padStart(2, '0')
    : '';
}

/**
 * Check whether a register cell indicates
 * enrollment in a subject.
 */
function yes_(value) {
  const text = String(
    value == null ? '' : value
  )
    .trim()
    .toLowerCase();

  return text === 'yes' || text === 'true';
}

/**
 * Validate academic year, grade and term.
 */
function validateContext_(year, grade, term) {
  const y = Number(year);
  const g = normalizeGrade_(grade);
  const t = String(term || '').trim();

  if (
    !Number.isInteger(y) ||
    y < 2020 ||
    y > 2100
  ) {
    throw new Error('Invalid academic year.');
  }

  if (!g) {
    throw new Error('Invalid grade.');
  }

  // Make sure the grade has a configured register.
  getRegisterConfig_(g);

  if (!/^Term [123]$/.test(t)) {
    throw new Error('Invalid term.');
  }

  return {
    year: y,
    grade: g,
    term: t
  };
}

/**
 * Normalize a stored or submitted mark for comparison.
 */
function normalizeStoredMark_(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const text = String(value).trim();
  if (!text) return '';
  if (text.toUpperCase() === 'ABSENT' || text.toUpperCase() === 'AB') {
    return 'ABSENT';
  }
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const n = Number(text);
    if (Number.isFinite(n)) return n;
  }
  return text;
}

/**
 * Check whether two normalized marks represent the same value.
 */
function marksEqual_(a, b) {
  const na = normalizeStoredMark_(a);
  const nb = normalizeStoredMark_(b);
  if (na === '' && nb === '') return true;
  if (na === '' || nb === '') return false;
  if (na === 'ABSENT' || nb === 'ABSENT') return na === nb;
  if (typeof na === 'number' && typeof nb === 'number') {
    return Math.abs(na - nb) < 1e-9;
  }
  return String(na) === String(nb);
}

/**
 * Protect spreadsheet audit/string fields from accidental formula injection.
 */
function safeAuditCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  const text = String(value);
  if (/^[=+\-@]/.test(text)) return "'" + text;
  return text;
}

/* ========== REGISTER ROUTING ========== */

function getRegisterConfig_(grade) {
  const normalizedGrade = normalizeGrade_(grade);
  if (!normalizedGrade) {
    throw new Error('Invalid grade: ' + grade);
  }

  const config = REGISTER_CONFIG.find(item =>
    item.grades.includes(normalizedGrade)
  );

  if (!config) {
    throw new Error(
      'No student register configured for ' +
      normalizedGrade
    );
  }

  return config;
}

function getRegisterSheetForGrade_(grade) {
  const config = getRegisterConfig_(grade);
  const sheet = book_().getSheetByName(
    config.sheetName
  );

  if (!sheet) {
    throw new Error(
      'Missing student register tab: ' +
      config.sheetName
    );
  }

  return sheet;
}

/* ========== STUDENT REGISTER ========== */

function readRegister_(grade) {
  const config = grade
    ? getRegisterConfig_(grade)
    : getRegisterConfig_('Grade 06');

  const memKey = 'reg:' + config.sheetName;
  const mem = execCacheGet_(memKey);
  if (mem !== undefined) return mem;

  const rows = getSheetDataCached_(config.sheetName, false);
  if (!rows) {
    throw new Error(
      'Missing register sheet: ' +
      config.sheetName
    );
  }

  if (rows.length < 2) {
    throw new Error(
      'Register "' +
      config.sheetName +
      '" must contain two header rows.'
    );
  }

  const mainHeaders = rows[0];
  const optionHeaders = rows[1];
  const columns = Object.create(null);

  const count = Math.max(
    mainHeaders.length,
    optionHeaders.length
  );

  /*
   * Columns:
   * A = Student ID
   * B = Student Name
   * C = Grade
   * Subjects start from column D.
   */
  for (let col = 3; col < count; col++) {
    const option = String(
      optionHeaders[col] || ''
    ).trim();

    const heading = String(
      mainHeaders[col] || ''
    ).trim();

    const subject = option || heading;

    if (
      !subject ||
      /^(religion|aesthetic)$/i.test(subject)
    ) {
      continue;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        columns,
        subject
      )
    ) {
      throw new Error(
        'Duplicate subject heading "' +
        subject +
        '" in register "' +
        config.sheetName +
        '".'
      );
    }

    columns[subject] = col;
  }

  if (!Object.keys(columns).length) {
    throw new Error(
      'No subjects found in register: ' +
      config.sheetName
    );
  }

  return execCacheSet_(memKey, {
    rows,
    columns,
    sheetName: config.sheetName,
    allowedGrades: config.grades.slice()
  });
}

function readStudents_(rows) {
  const students = [];
  const seen = new Set();
  let currentGrade = '';

  for (let i = 2; i < rows.length; i++) {
    const row = rows[i];
    const detectedGrade = normalizeGrade_(
      row[2]
    );

    if (detectedGrade) {
      currentGrade = detectedGrade;
    }

    const id = String(
      row[0] || ''
    ).trim();

    const name = String(
      row[1] || ''
    ).trim();

    if (!id && !name) {
      continue;
    }

    if (
      !id ||
      !name ||
      !currentGrade
    ) {
      throw new Error(
        'Incomplete student record at row ' +
        (i + 1)
      );
    }

    if (seen.has(id)) {
      throw new Error(
        'Duplicate Student ID: ' + id
      );
    }

    seen.add(id);

    students.push({
      id,
      name,
      grade: currentGrade,
      row
    });
  }

  return students;
}

/* ========== MULTI-REGISTER VALIDATION ========== */

function readAllRegisters_() {
  const mem = execCacheGet_('all_registers');
  if (mem !== undefined) return mem;

  const registers = [];
  const schoolIds = new Map();
  const ss = book_();

  for (const config of REGISTER_CONFIG) {
    if (!ss.getSheetByName(config.sheetName)) {
      continue;
    }

    const register = readRegister_(
      config.grades[0]
    );

    const students = readStudents_(
      register.rows
    );

    for (const student of students) {
      if (
        !config.grades.includes(
          student.grade
        )
      ) {
        throw new Error(
          'Student ' +
          student.id +
          ' has grade ' +
          student.grade +
          ' in the wrong register: ' +
          config.sheetName
        );
      }

      if (schoolIds.has(student.id)) {
        throw new Error(
          'Duplicate Student ID across registers: ' +
          student.id +
          '. Found in ' +
          schoolIds.get(student.id) +
          ' and ' +
          config.sheetName
        );
      }

      schoolIds.set(
        student.id,
        config.sheetName
      );
    }

    registers.push({
      sheetName: config.sheetName,
      grades: config.grades.slice(),
      rows: register.rows,
      columns: register.columns,
      students
    });
  }

  if (!registers.length) {
    throw new Error(
      'No student register tabs found. Create at least one configured register tab (e.g., Grade 06 to 09).'
    );
  }

  return execCacheSet_('all_registers', registers);
}

/* ========== FRONTEND SETUP ========== */

function getSetupInternal_() {
  const mem = execCacheGet_('setup:base');
  const schoolSettings = getSchoolBrandingInternal_();
  if (mem !== undefined) {
    return {
      ...mem,
      schoolSettings
    };
  }

  const ver = cacheDataVersion_();
  const cacheKey = 'SETUP_' + ver;
  const cached = cacheGetJson_(cacheKey);
  if (cached) {
    execCacheSet_('setup:base', cached);
    return {
      ...cached,
      schoolSettings
    };
  }

  const registers = readAllRegisters_();

  const allGrades = new Set();
  const allSubjects = new Set();
  const subjectsByGrade = {};
  const registerSheets = {};

  for (const register of registers) {
    const subjects = Object.keys(
      register.columns
    );

    for (const subject of subjects) {
      allSubjects.add(subject);
    }

    for (const grade of register.grades) {
      const gradeStudents =
        register.students.filter(
          student => student.grade === grade
        );

      if (gradeStudents.length > 0) {
        allGrades.add(grade);
      }

      subjectsByGrade[grade] =
        subjects.slice();

      registerSheets[grade] =
        register.sheetName;
    }
  }

  const setup = {
    grades: [...allGrades].sort(),
    subjects: [...allSubjects].sort(),
    subjectsByGrade,
    registerSheets,
    registerSheet: 'Multiple Registers'
  };

  cachePutJson_(cacheKey, setup, CACHE_TTL_DATA_);
  execCacheSet_('setup:base', setup);
  return {
    ...setup,
    schoolSettings
  };
}

/**
 * Return setup filtered to the signed-in account's assigned classes/subjects.
 * Administrators receive all configured grades and subjects.
 */
function getSetupForAccountInternal_(account) {
  const setup = getSetupInternal_();
  if (!account || account.role === 'ADMIN') {
    return {
      ...setup,
      isRestricted: false,
      assignedGrades: null,
      assignedSubjects: null,
      role: account ? account.role : 'ADMIN'
    };
  }

  const assignment = teacherGetAssignments_(account.username);
  const allowedGrades = assignment.grades
    ? setup.grades.filter(g => assignment.grades.includes(g))
    : setup.grades.slice();

  const subjectsByGrade = {};
  const registerSheets = {};
  const allowedSubjectsSet = new Set();

  const subjectsMap = (setup && setup.subjectsByGrade && typeof setup.subjectsByGrade === 'object')
    ? setup.subjectsByGrade
    : {};
  const registerSheetsMap = (setup && setup.registerSheets && typeof setup.registerSheets === 'object')
    ? setup.registerSheets
    : {};

  for (const grade of allowedGrades) {
    const rawList = Array.isArray(subjectsMap[grade])
      ? subjectsMap[grade]
      : [];
    const filteredList = assignment.subjects
      ? rawList.filter(s => assignment.subjects.includes(s))
      : rawList.slice();

    subjectsByGrade[grade] = filteredList;
    registerSheets[grade] = registerSheetsMap[grade] || '';
    for (const subj of filteredList) {
      allowedSubjectsSet.add(subj);
    }
  }

  return {
    grades: allowedGrades,
    subjects: [...allowedSubjectsSet].sort(),
    subjectsByGrade,
    registerSheets,
    registerSheet: setup.registerSheet,
    schoolSettings: setup.schoolSettings,
    isRestricted: Boolean(assignment.grades || assignment.subjects),
    assignedGrades: assignment.grades ? assignment.grades.slice() : null,
    assignedSubjects: assignment.subjects ? assignment.subjects.slice() : null,
    role: account.role
  };
}

/* ========== STUDENTS FOR MARKS ENTRY ========== */

function getStudentsInternal_(grade, subject) {
  const normalizedGrade = normalizeGrade_(
    grade
  );

  const selectedSubject = String(
    subject || ''
  ).trim();

  if (!normalizedGrade) {
    throw new Error('Invalid grade.');
  }

  const register = readRegister_(
    normalizedGrade
  );

  if (
    !Object.prototype.hasOwnProperty.call(
      register.columns,
      selectedSubject
    )
  ) {
    throw new Error(
      'Unknown subject "' +
      selectedSubject +
      '" for ' +
      normalizedGrade
    );
  }

  const subjectColumn =
    register.columns[selectedSubject];

  return readStudents_(
    register.rows
  )
    .filter(student =>
      student.grade === normalizedGrade &&
      yes_(
        student.row[subjectColumn]
      )
    )
    .map(student => ({
      id: student.id,
      name: student.name
    }));
}

/* ========== SHEET INITIALIZATION ========== */

function ensureSheet_(name, headers) {
  const spreadsheet = book_();
  let sheet = spreadsheet.getSheetByName(
    name
  );

  if (!sheet) {
    sheet = spreadsheet.insertSheet(
      name
    );

    sheet
      .getRange(
        1,
        1,
        1,
        headers.length
      )
      .setValues([headers]);

    sheet.setFrozenRows(1);
    return sheet;
  }

  // Safely upgrade existing 9-column marks/SBA sheets without touching marks.
  if ((name === MARKS_SHEET || name === SBA_SHEET) && headers.length === 10) {
    const current = sheet.getRange(1, 1, 1, 9).getDisplayValues()[0];
    if (current.join('|') === headers.slice(0, 9).join('|')) {
      const tenth = String(sheet.getRange(1, 10).getDisplayValue()).trim();
      if (tenth === '') {
        sheet.getRange(1, 10).setValue('SubmittedBy');
      } else if (tenth !== 'SubmittedBy') {
        throw new Error('Column J is occupied; cannot add SubmittedBy safely.');
      }
    }
  }

  const existing = sheet
    .getRange(
      1,
      1,
      1,
      headers.length
    )
    .getDisplayValues()[0];

  if (
    existing.join('|') !==
    headers.join('|')
  ) {
    throw new Error(
      'Unexpected column structure in ' +
      name +
      '. Existing data was not changed.'
    );
  }

  return sheet;
}

/* ========== BACKGROUND MARKS AUDIT LOG ========== */

/**
 * Append mark create/update audit records in the background.
 * Failures are logged to Apps Script execution logs and never block
 * teachers from saving or updating marks.
 */
function logMarksAuditNonBlocking_(records, meta) {
  if (!Array.isArray(records) || !records.length) return;
  try {
    const auditSheet = ensureSheet_(MARKS_AUDIT_SHEET, MARKS_AUDIT_HEADERS);
    const rows = records.map(rec => [
      meta.now,
      meta.username,
      meta.role,
      meta.assessmentType,
      meta.year,
      meta.grade,
      meta.term,
      safeAuditCell_(rec.studentId),
      safeAuditCell_(rec.studentName),
      safeAuditCell_(meta.subject),
      rec.action,
      rec.oldMark === '' || rec.oldMark === null || rec.oldMark === undefined ? '' : rec.oldMark,
      rec.newMark
    ]);
    auditSheet
      .getRange(auditSheet.getLastRow() + 1, 1, rows.length, MARKS_AUDIT_HEADERS.length)
      .setValues(rows);
  } catch (err) {
    console.error('MARKS AUDIT LOG FAILED (' + meta.assessmentType + ' ' + meta.grade + ' ' + meta.subject + '): ' + String(err));
  }
}

/**
 * Admin-only reader for background marks edit accountability logs.
 */
function getMarksAuditLogInternal_(year, grade, limit) {
  const sheet = book_().getSheetByName(MARKS_AUDIT_SHEET);
  if (!sheet || sheet.getLastRow() < 2) {
    return { entries: [], total: 0 };
  }

  const actual = sheet.getRange(1, 1, 1, MARKS_AUDIT_HEADERS.length).getDisplayValues()[0];
  if (actual.join('|') !== MARKS_AUDIT_HEADERS.join('|')) {
    throw new Error('Unexpected Marks_Audit sheet headings.');
  }

  const yearFilter = year !== null && year !== undefined && String(year).trim() !== '' && String(year).trim().toUpperCase() !== 'ALL'
    ? Number(year)
    : null;
  const gradeFilter = grade && String(grade).trim().toUpperCase() !== 'ALL'
    ? normalizeGrade_(grade)
    : '';
  const maxEntries = Math.max(1, Math.min(500, Number(limit) || 100));

  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, MARKS_AUDIT_HEADERS.length).getValues();
  const matched = [];
  for (let i = values.length - 1; i >= 0; i--) {
    const r = values[i];
    if (r.every(cell => cell === '' || cell === null)) continue;
    const rowYear = Number(r[4]);
    const rowGrade = normalizeGrade_(r[5]);
    if (yearFilter !== null && rowYear !== yearFilter) continue;
    if (gradeFilter && rowGrade !== gradeFilter) continue;

    matched.push({
      timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0] || ''),
      username: String(r[1] || ''),
      role: String(r[2] || ''),
      assessmentType: String(r[3] || ''),
      year: rowYear,
      grade: rowGrade,
      term: String(r[6] || ''),
      studentId: String(r[7] || ''),
      studentName: String(r[8] || ''),
      subject: String(r[9] || ''),
      action: String(r[10] || ''),
      oldMark: r[11] === '' || r[11] === null || r[11] === undefined ? '' : r[11],
      newMark: r[12] === '' || r[12] === null || r[12] === undefined ? '' : r[12]
    });

    if (matched.length >= maxEntries) break;
  }

  return {
    entries: matched,
    total: matched.length
  };
}

/* ========== MARKS SUBMISSION & DIRECT UPDATES ========== */

/**
 * Shared internal writer for both Marks_Entries (EXAM) and SBA_Entries (SBA).
 * Supports both creating new marks and directly updating existing marks,
 * with batched contiguous range writes, non-blocking background audit logging,
 * and automatic cache invalidation.
 */
function saveAssessmentMarksInternal_(sheetName, assessmentType, payload, submittedBy, actorRole) {
  const submitter = String(submittedBy || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9._-]{3,31}$/.test(submitter)) {
    throw new Error('Unauthorized: valid submitter identity required.');
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('Missing marks submission.');
  }

  const context = validateContext_(
    payload.year,
    payload.grade,
    payload.term
  );

  const subject = String(
    payload.subject || ''
  ).trim();

  if (
    !Array.isArray(payload.marks) ||
    !payload.marks.length
  ) {
    throw new Error('No marks submitted.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const enrolledStudents = getStudentsInternal_(
      context.grade,
      subject
    );

    const allowedNames = new Map(
      enrolledStudents.map(student => [student.id, student.name])
    );

    const submittedIds = new Set();
    const entries = [];

    for (const item of payload.marks) {
      if (!item || typeof item !== 'object') {
        throw new Error('Invalid mark record in submission.');
      }

      const id = String(
        item.id || ''
      ).trim();

      if (!allowedNames.has(id)) {
        throw new Error('Student is not enrolled: ' + id);
      }

      if (submittedIds.has(id)) {
        throw new Error('Duplicate student in submission: ' + id);
      }

      submittedIds.add(id);

      if (
        item.mark === '' ||
        item.mark === null ||
        item.mark === undefined
      ) {
        continue;
      }

      const markText = String(item.mark).trim();
      let mark;

      if (markText.toUpperCase() === 'ABSENT') {
        mark = 'ABSENT';
      } else {
        if (
          typeof item.mark === 'boolean' ||
          !/^\d+(?:\.\d+)?$/.test(markText)
        ) {
          throw new Error('Invalid mark for student ' + id);
        }

        mark = Number(markText);

        if (!Number.isFinite(mark) || mark < 0 || mark > 100) {
          throw new Error(
            'Marks must be between 0 and 100 for student ' + id
          );
        }
      }

      entries.push({
        id,
        name: allowedNames.get(id),
        mark
      });
    }

    if (!entries.length) {
      throw new Error('Enter at least one mark.');
    }

    const marksSheet = ensureSheet_(sheetName, MARKS_HEADERS);
    const storedRows = marksSheet.getDataRange().getValues();
    const existingMap = new Map();

    for (let i = 1; i < storedRows.length; i++) {
      const row = storedRows[i];

      if (row.every(cell => cell === '' || cell === null)) {
        continue;
      }

      if ([row[0], row[1], row[2], row[3], row[6]].some(
        cell => cell === '' || cell === null
      )) {
        throw new Error(
          'Incomplete stored marks record at row ' + (i + 1) +
          ' in ' + sheetName
        );
      }

      const key = [
        Number(row[0]),
        normalizeGrade_(row[1]),
        String(row[2]).trim(),
        String(row[3]).trim(),
        String(row[6]).trim()
      ].join('|');

      if (existingMap.has(key)) {
        throw new Error(
          'Duplicate stored marks detected in ' + sheetName + ': ' + key
        );
      }

      existingMap.set(key, {
        rowNumber: i + 1,
        mark: normalizeStoredMark_(row[7])
      });
    }

    const group = RELIGION.includes(subject)
      ? 'Religion'
      : AESTHETIC.includes(subject)
        ? 'Aesthetic'
        : subject;

    const now = new Date();
    const newRows = [];
    const updates = [];
    const auditRecords = [];
    let unchanged = 0;

    for (const entry of entries) {
      const key = [
        context.year,
        context.grade,
        context.term,
        entry.id,
        subject
      ].join('|');

      if (existingMap.has(key)) {
        const existing = existingMap.get(key);
        if (marksEqual_(existing.mark, entry.mark)) {
          unchanged++;
          continue;
        }
        updates.push({
          rowNumber: existing.rowNumber,
          values: [
            entry.name,
            group,
            subject,
            entry.mark,
            now,
            submitter
          ]
        });
        auditRecords.push({
          studentId: entry.id,
          studentName: entry.name,
          action: 'UPDATE',
          oldMark: existing.mark,
          newMark: entry.mark
        });
      } else {
        existingMap.set(key, {
          rowNumber: -1,
          mark: entry.mark
        });
        newRows.push([
          context.year,
          context.grade,
          context.term,
          entry.id,
          entry.name,
          group,
          subject,
          entry.mark,
          now,
          submitter
        ]);
        auditRecords.push({
          studentId: entry.id,
          studentName: entry.name,
          action: 'CREATE',
          oldMark: '',
          newMark: entry.mark
        });
      }
    }

    if (updates.length) {
      updates.sort((a, b) => a.rowNumber - b.rowNumber);
      let start = 0;
      while (start < updates.length) {
        let end = start;
        while (
          end + 1 < updates.length &&
          updates[end + 1].rowNumber === updates[end].rowNumber + 1
        ) {
          end++;
        }
        const batchValues = [];
        for (let k = start; k <= end; k++) {
          batchValues.push(updates[k].values);
        }
        marksSheet
          .getRange(updates[start].rowNumber, 5, batchValues.length, 6)
          .setValues(batchValues);
        start = end + 1;
      }
    }

    if (newRows.length) {
      marksSheet
        .getRange(
          marksSheet.getLastRow() + 1,
          1,
          newRows.length,
          MARKS_HEADERS.length
        )
        .setValues(newRows);
    }

    if (auditRecords.length) {
      logMarksAuditNonBlocking_(auditRecords, {
        now,
        username: submitter,
        role: String(actorRole || ''),
        assessmentType,
        year: context.year,
        grade: context.grade,
        term: context.term,
        subject
      });
    }

    if (newRows.length || updates.length) {
      cacheBumpDataVersion_();
    }

    return {
      success: true,
      added: newRows.length,
      updated: updates.length,
      unchanged,
      savedCount: newRows.length + updates.length,
      sheetName,
      grade: context.grade
    };
  } finally {
    lock.releaseLock();
  }
}

function saveMarksInternal_(payload, submittedBy, actorRole) {
  return saveAssessmentMarksInternal_(
    MARKS_SHEET,
    'EXAM',
    payload,
    submittedBy,
    actorRole
  );
}

/* ========== SBA MARKS SUBMISSION ========== */

function saveSBAMarksInternal_(payload, submittedBy, actorRole) {
  return saveAssessmentMarksInternal_(
    SBA_SHEET,
    'SBA',
    payload,
    submittedBy,
    actorRole
  );
}

/* ========== TEST & DIAGNOSTICS ========== */

function testConnection_() {
  const setup = getSetupInternal_();

  const registerSummary = REGISTER_CONFIG.map(config => {
    const sheet = book_().getSheetByName(config.sheetName);
    return {
      sheetName: config.sheetName,
      exists: Boolean(sheet),
      rows: sheet ? sheet.getLastRow() : 0
    };
  });

  const marksSheet = book_().getSheetByName(MARKS_SHEET);
  const sbaSheet = book_().getSheetByName(SBA_SHEET);
  const auditSheet = book_().getSheetByName(MARKS_AUDIT_SHEET);

  const output = {
    spreadsheet: book_().getName(),
    availableGrades: setup.grades,
    availableSubjects: setup.subjects.length,
    schoolSettings: setup.schoolSettings,
    registers: registerSummary,
    marksSheetExists: Boolean(marksSheet),
    marksRows: marksSheet ? marksSheet.getLastRow() : 0,
    sbaSheetExists: Boolean(sbaSheet),
    sbaRows: sbaSheet ? sbaSheet.getLastRow() : 0,
    auditSheetExists: Boolean(auditSheet),
    auditRows: auditSheet ? auditSheet.getLastRow() : 0
  };

  Logger.log(JSON.stringify(output, null, 2));
  return output;
}

function debugMarksSheet() {
  const sheet = ensureSheet_(MARKS_SHEET, MARKS_HEADERS);
  const data = sheet.getDataRange().getValues();

  Logger.log('Rows: ' + data.length);
  Logger.log(JSON.stringify(data.slice(0, 10), null, 2));
}

function testConnection() {
  return testConnection_();
}