/* Public demo: fictional records and demo branding are stored in this browser only. */
window.DemoStorage = {
  key: 'school_marks_demo_v2_final',
  createFallback() {
    const fallback = JSON.parse(JSON.stringify(window.DEMO_INITIAL_DATA));
    if (!fallback.logoDataUrl && typeof window.createDemoSampleLogoDataUrl === 'function') {
      fallback.logoDataUrl = window.createDemoSampleLogoDataUrl();
    }
    return fallback;
  },
  sanitizeLogoDataUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.length > 32000) return '';
    if (!/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return '';
    return trimmed;
  },
  load() {
    const fallback = this.createFallback();
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) {
        const value = JSON.parse(raw);
        if (value && Array.isArray(value.students)) {
          if (typeof value.schoolName !== 'string' || value.schoolName.trim().length < 2) {
            value.schoolName = fallback.schoolName;
          } else {
            value.schoolName = value.schoolName.trim().slice(0, 120);
          }
          const rawYear = Number(value.academicYear);
          value.academicYear = Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100
            ? rawYear
            : fallback.academicYear;
          value.logoDataUrl = this.sanitizeLogoDataUrl(value.logoDataUrl);
          if (typeof value.demoSetupCompleted !== 'boolean') {
            value.demoSetupCompleted = true;
          }
          if (!value.demoAdminAlias || typeof value.demoAdminAlias !== 'object') {
            value.demoAdminAlias = null;
          }
          if (!value.teacherAssignments || typeof value.teacherAssignments !== 'object') {
            value.teacherAssignments = fallback.teacherAssignments;
          }
          if (!Array.isArray(value.marksAudit)) {
            value.marksAudit = [];
          }
          return value;
        }
      }
    } catch (error) {
      console.warn('Demo storage unavailable:', error);
    }
    return fallback;
  },
  save(data) {
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch (error) {
      console.warn('Demo storage unavailable:', error);
    }
  },
  reset() {
    try {
      localStorage.removeItem(this.key);
    } catch (error) {}
    return this.load();
  },
  resetToFirstRunSetup() {
    const fresh = this.createFallback();
    fresh.demoSetupCompleted = false;
    fresh.demoAdminAlias = null;
    this.save(fresh);
    return fresh;
  }
};