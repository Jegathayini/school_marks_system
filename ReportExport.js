/**
 * ReportExport.gs — School Academic Management
 * Generates A4 Portrait PDF reports with official school branding (name, logo, academic year).
 * Run exportStartInternal_(year), then repeatedly exportNextInternal_(jobId) from Index.html.
 * Reports are read-only; only temporary Google Drive documents/files are created.
 * IMPORTANT: Restrict web-app access to authorized school staff before using real data.
 */
const EXPORT_ROOT_NAME = 'School Academic Reports';
const EXPORT_JOB_PREFIX = 'academic_export_';
const EXPORT_BATCH_SIZE = 2; // Conservative: student reports call getAnalysisInternal_() three times.

function exportRoot_() {
  const folders = DriveApp.getFoldersByName(EXPORT_ROOT_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(EXPORT_ROOT_NAME);
}
function exportProperty_(id) { return EXPORT_JOB_PREFIX + id; }
function exportJob_(id) {
  const raw = PropertiesService.getScriptProperties().getProperty(exportProperty_(id));
  if (!raw) throw new Error('Export job not found or expired. Start a new export.');
  return JSON.parse(raw);
}
function exportSave_(job) {
  PropertiesService.getScriptProperties().setProperty(exportProperty_(job.id), JSON.stringify(job));
}
function exportYear_(value) {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2020 || year > 2100) throw new Error('Invalid academic year.');
  return year;
}
function exportStartInternal_(year) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const y = exportYear_(year);
    const grades = getSetupInternal_().grades;
    const tasks = [];
    for (const grade of grades) {
      for (const term of ['Term 1', 'Term 2', 'Term 3']) tasks.push({type:'subject', grade, term});
      tasks.push({type:'term', grade});
      for (const student of getReportStudentsInternal_(grade)) tasks.push({type:'student', grade, studentId:student.id});
    }
    if (!tasks.length) throw new Error('No report tasks found.');
    const id = Utilities.getUuid();
    const workFolder = exportRoot_().createFolder('_WORK_' + y + '_' + id);
    const job = {id, year:y, folderId:workFolder.getId(), index:0, tasks, errors:[], status:'running'};
    exportSave_(job);
    return {jobId:id, done:0, total:tasks.length, status:'running'};
  } finally { lock.releaseLock(); }
}
function exportSafeName_(text) {
  return String(text).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 90);
}
function exportCell_(value) {
  return value === null || value === undefined || value === '' ? 'Pending' : String(value);
}
function exportParagraph_(body, value) { body.appendParagraph(String(value)); }
function exportTable_(body, rows) {
  if (rows.length) body.appendTable(rows.map(row => row.map(exportCell_)));
}
function exportLogoBlob_(logoDataUrl) {
  if (!logoDataUrl || typeof logoDataUrl !== 'string') return null;
  const match = logoDataUrl.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  try {
    const mime = match[1].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg';
    const bytes = Utilities.base64Decode(match[2]);
    return Utilities.newBlob(bytes, mime, 'school-logo.' + (mime === 'image/png' ? 'png' : 'jpg'));
  } catch (e) {
    return null;
  }
}
function exportBuildDocument_(task, year) {
  const branding = typeof getSchoolBrandingInternal_ === 'function'
    ? getSchoolBrandingInternal_()
    : { schoolName: 'School Academic Management', academicYear: year, logoDataUrl: '' };
  const schoolName = branding && branding.schoolName ? branding.schoolName : 'School Academic Management';
  const title = task.type === 'subject' ? task.grade + ' - ' + task.term + ' - Subjectwise Analysis'
    : task.type === 'term' ? task.grade + ' - Termwise Analysis'
    : task.grade + ' - ' + task.studentId + ' - Student Performance';
  const doc = DocumentApp.create(schoolName + ' - ' + title);
  try {
    const body = doc.getBody();
    // Enforce A4 Portrait page geometry (210mm x 297mm = 595.28 x 841.89 pt)
    body.setPageWidth(595.28);
    body.setPageHeight(841.89);
    body.setMarginTop(40);
    body.setMarginBottom(40);
    body.setMarginLeft(36);
    body.setMarginRight(36);

    const logoBlob = exportLogoBlob_(branding ? branding.logoDataUrl : '');
    if (logoBlob) {
      const headerTable = body.appendTable([['', schoolName.toUpperCase() + '\n' + title + '\nAcademic Year: ' + year]]);
      headerTable.setBorderWidth(0);
      const logoCell = headerTable.getRow(0).getCell(0);
      logoCell.setWidth(62);
      const imgPara = logoCell.getChild(0).asParagraph();
      const img = imgPara.appendInlineImage(logoBlob);
      const origW = img.getWidth() || 48;
      const origH = img.getHeight() || 48;
      const scale = Math.min(48 / origW, 48 / origH);
      img.setWidth(Math.round(origW * scale));
      img.setHeight(Math.round(origH * scale));
      const textCell = headerTable.getRow(0).getCell(1);
      textCell.getChild(0).asParagraph().setHeading(DocumentApp.ParagraphHeading.HEADING2);
    } else {
      body.appendParagraph(schoolName.toUpperCase()).setHeading(DocumentApp.ParagraphHeading.HEADING1);
      body.appendParagraph(title).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      exportParagraph_(body, 'Academic year: ' + year);
    }

    if (task.type === 'subject') {
      const a = getAnalysisInternal_(year, task.grade, task.term) || {};
      const subjectRows = Array.isArray(a.subjects) ? a.subjects : [];
      const studentRows = Array.isArray(a.students) ? a.students : [];
      const warnObj = (a.warnings && typeof a.warnings === 'object') ? a.warnings : {};
      const dupCount = Array.isArray(warnObj.duplicates) ? warnObj.duplicates.length : 0;
      const invCount = Array.isArray(warnObj.invalidOrUnmatched) ? warnObj.invalidOrUnmatched.length : 0;
      exportParagraph_(body, 'Students: ' + (a.studentCount || 0) + ' | Complete: ' + (a.completeCount || 0) + ' | Pending: ' + (a.pendingCount || 0));
      exportParagraph_(body, 'Class average: ' + exportCell_(a.classAverage));
      body.appendParagraph('Subject performance').setHeading(DocumentApp.ParagraphHeading.HEADING3);
      exportTable_(body, [['Subject','Enrolled','Entered','Absent','Pending','Average','Highest','Lowest']].concat(
        subjectRows.map(s => [s.subject,s.enrolled,s.entered,s.absent,s.pending,s.average,s.highest,s.lowest])));
      body.appendParagraph('Student results').setHeading(DocumentApp.ParagraphHeading.HEADING3);
      exportTable_(body, [['Student ID','Name','Entered','Total','Average','Status']].concat(
        studentRows.map(s => [s.id,s.name,s.entered+'/'+s.expected,s.totalRecorded,s.average,s.complete?'Complete':'Pending'])));
      exportParagraph_(body, 'Duplicate warnings: ' + dupCount + '; invalid/unmatched: ' + invCount);
    } else if (task.type === 'term') {
      const c = getTermComparisonInternal_(year, task.grade) || {};
      const termRows = Array.isArray(c.terms) ? c.terms : [];
      const subjectRows = Array.isArray(c.subjects) ? c.subjects : [];
      exportParagraph_(body, 'Registered students: ' + (c.studentCount || 0));
      exportTable_(body, [['Term','Class average','Entered','Expected','Absent','Missing','Completion %']].concat(
        termRows.map(t => [t.term,t.classAverage,t.entered,t.expected,t.absent,t.missing,t.completionPercentage])));
      body.appendParagraph('Subject averages across terms').setHeading(DocumentApp.ParagraphHeading.HEADING3);
      exportTable_(body, [['Subject','Term 1','Term 2','Term 3']].concat(
        subjectRows.map(s => [s.subject].concat((Array.isArray(s.terms) ? s.terms : []).map(t => t.average)))));
      exportParagraph_(body, 'Comparisons marked incomplete are not final performance changes.');
    } else {
      const r = getStudentReportInternal_(year, task.grade, task.studentId) || {};
      const rStudent = r.student || { id: task.studentId, name: '' };
      const rTerms = Array.isArray(r.terms) ? r.terms : [];
      const rSubjects = Array.isArray(r.subjects) ? r.subjects : [];
      const rWarnings = Array.isArray(r.warnings) ? r.warnings : [];
      exportParagraph_(body, 'Student: ' + rStudent.name + ' | ID: ' + rStudent.id);
      exportTable_(body, [['Term','Recorded','Absent','Average','Status']].concat(
        rTerms.map(t => [t.term,t.entered+'/'+t.expected,t.absent,t.average,t.complete?'Complete':'Pending'])));
      body.appendParagraph('Subject marks').setHeading(DocumentApp.ParagraphHeading.HEADING3);
      exportTable_(body, [['Subject','Term 1','Term 2','Term 3']].concat(rSubjects.map(subject =>
        [subject].concat(rTerms.map(term => {
          const mark = (Array.isArray(term.marks) ? term.marks : []).find(m => m.subject === subject);
          return mark ? mark.mark : null;
        })))));
      exportParagraph_(body, 'Available average: ' + exportCell_(r.overallAverage));
      exportParagraph_(body, 'Final annual average: ' + exportCell_(r.annualAverage));
      if (rWarnings.length) exportParagraph_(body, 'Data warnings: ' + rWarnings.join('; '));
    }
    exportParagraph_(body, 'AB = absent (counts as zero). Pending = no valid recorded mark.');
    doc.saveAndClose();
    const file = DriveApp.getFileById(doc.getId());
    return {pdf:file.getAs(MimeType.PDF), documentId:doc.getId()};
  } catch (error) {
    try { doc.saveAndClose(); } catch (_) {}
    DriveApp.getFileById(doc.getId()).setTrashed(true);
    throw error;
  }
}
function exportTaskName_(task) {
  if (task.type === 'subject') return '1. Subjectwise Analysis/' + exportSafeName_(task.grade + ' - ' + task.term) + '.pdf';
  if (task.type === 'term') return '2. Termwise Analysis/' + exportSafeName_(task.grade) + '.pdf';
  return '3. Student Performance Reports/' + exportSafeName_(task.grade) + '/' + exportSafeName_(task.studentId) + '.pdf';
}
function exportNextInternal_(jobId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const job = exportJob_(jobId);
    if (job.status === 'complete') return {status:'complete',done:job.index,total:job.tasks.length,url:job.url,errors:job.errors};
    if (job.status !== 'running') throw new Error('Export job is not running.');
    const folder = DriveApp.getFolderById(job.folderId);
    const stop = Math.min(job.index + EXPORT_BATCH_SIZE, job.tasks.length);
    for (; job.index < stop; job.index++) {
      const task = job.tasks[job.index];
      let tempId = null;
      try {
        const generated = exportBuildDocument_(task, job.year);
        tempId = generated.documentId;
        const name = exportTaskName_(task);
        folder.createFile(generated.pdf.setName(name));
      } catch (e) {
        job.errors.push({task:exportTaskName_(task),message:String(e.message || e)});
      } finally {
        if (tempId) DriveApp.getFileById(tempId).setTrashed(true);
      }
    }
    exportSave_(job);
    return {status:'running',done:job.index,total:job.tasks.length,errors:job.errors};
  } finally { lock.releaseLock(); }
}
function exportFinishInternal_(jobId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const job = exportJob_(jobId);
    if (job.status === 'complete') return {status:'complete',done:job.index,total:job.tasks.length,url:job.url,errors:job.errors};
    if (job.index !== job.tasks.length) throw new Error('Export is still processing.');
    if (job.errors.length) throw new Error(job.errors.length + ' report(s) failed. Review errors; ZIP was not finalized.');
    const folder = DriveApp.getFolderById(job.folderId);
    const files = folder.getFiles();
    const blobs = [];
    while (files.hasNext()) {
      const f = files.next();
      blobs.push(f.getBlob().setName(f.getName()));
    }
    if (!blobs.length) throw new Error('No PDFs generated.');
    const zipName = 'School_Academic_Reports_' + job.year + '.zip';
    const zip = Utilities.zip(blobs, zipName);
    const saved = exportRoot_().createFile(zip);
    job.status = 'complete';
    job.url = saved.getUrl();
    job.fileId = saved.getId();
    exportSave_(job);
    folder.setTrashed(true);
    return {status:'complete',done:job.index,total:job.tasks.length,url:job.url,errors:job.errors};
  } finally { lock.releaseLock(); }
}