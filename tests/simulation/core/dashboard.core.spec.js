/**
 * דשבורד נפרד 2026-12-23 — טביעת אצבע, רישומים/סטטיסטיקות/תשלומים,
 * וכל לחיץ מוביל בדיוק ליעד שלו. Firebase/WebAuthn מדומים בלבד.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openDashboard(page) {
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.admTab === 'function');
  await page.evaluate(async () => {
    window.confirm = () => true;
    window.__opened = [];
    window.open = (url) => { window.__opened.push(String(url)); return null; };
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'admin@sim.test',
      reauthenticateWithCredential: async () => {}, updatePassword: async () => {} };
    const recent = new Date(Date.now() - 2 * 86400000).toISOString();
    window.__store = {
      'admins/admin1': { active: true },
      'events/STPAID1': { code: 'STPAID1', name: 'אירוע משולם', date: '2027-02-01', startTime: '19:00', endTime: '23:00',
        ownerId: 'u1', ownerName: 'לקוח', paid: true, paidAmount: 499,
        storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'p', folder: 'f' } },
      'events/STPAID1/photos/p1': { url: 'https://res.cloudinary.com/x/image/upload/a.jpg' },
      'events/STPILOT': { code: 'STPILOT', name: 'אירוע פיילוט', date: '2027-02-02', startTime: '19:00', endTime: '23:00',
        ownerId: 'u1', ownerName: 'לקוח', pilot: true },
      'users/u1': { uid: 'u1', fullName: 'לקוח', email: 'c@sim.test', phone: '050', createdAt: recent },
      'users/u2': { uid: 'u2', fullName: 'בלי תאריך', email: 'd@sim.test' },
    };
    const ok = await verifyAdminAccess(mpCurrentUser);
    if (!ok) throw new Error('admin verify failed');
    activateAdminSession();
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    await admTab('events', document.querySelector('.admin-tab'));
  });
}

test('DASH-01: טביעת אצבע לדשבורד — רישום, נעילה חוסמת נתונים, פתיחה, כיבוי דורש פתיחה', async ({ page }) => {
  await openDashboard(page);
  const r = await page.evaluate(async () => {
    window.PublicKeyCredential = function () {};
    window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
    const credId = new Uint8Array([9, 8, 7]).buffer;
    let getCalls = 0;
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
      create: async () => ({ rawId: credId }),
      get: async () => { getCalls++; return { rawId: credId }; },
    }});
    const enrolled = await enrollBiometricLock();
    lockDeviceNow();
    const locked = isDeviceLocked();
    const sessionWhileLocked = isAdminSession();
    const bodyWhileLocked = document.getElementById('adm-body').innerHTML;
    const tabWhileLocked = await admTab('clients');
    const unlocked = await unlockWithBiometric();
    const bodyAfter = document.getElementById('adm-body').textContent;
    await toggleBiometricLock(); // כיבוי — חייב לדרוש פתיחה ביומטרית נוספת
    return { enrolled, locked, sessionWhileLocked, bodyWhileLocked, tabWhileLocked, unlocked,
      bodyAfterHasEvents: bodyAfter.includes('אירוע משולם'), bodyAfter: bodyAfter.slice(0,300), getCalls,
      lockRemoved: !localStorage.getItem('mp_biometric_lock_v1') };
  });
  expect(r.enrolled).toBe(true);
  expect(r.locked).toBe(true);
  expect(r.sessionWhileLocked).toBe(false);
  expect(r.bodyWhileLocked).toBe('');
  expect(r.tabWhileLocked).toBe(false);
  expect(r.unlocked).toBe(true);
  expect(r.bodyAfterHasEvents).toBe(true);
  expect(r.getCalls).toBeGreaterThanOrEqual(2);
  expect(r.lockRemoved).toBe(true);
});

test('DASH-02: רישומים, סטטיסטיקות ותשלומים מדויקים מהשרת, לא נמדד מסומן', async ({ page }) => {
  await openDashboard(page);
  const r = await page.evaluate(async () => {
    const st = _admStats();
    await admTab('revenue');
    const rev = document.getElementById('adm-body').textContent;
    await admTab('clients');
    const clients = document.getElementById('adm-body').textContent;
    await admTab('storage');
    const storage = document.getElementById('adm-body').textContent;
    return { st, rev, clients, storage };
  });
  expect(r.st.totalEvents).toBe(2);
  expect(r.st.clients).toBe(2);
  expect(r.st.reg30).toBe(1);
  expect(r.st.regUnknown).toBe(1);
  expect(r.st.revenue).toBe(499);
  expect(r.st.paid).toBe(1);
  expect(r.st.pilot).toBe(1);
  expect(r.rev).toContain('₪499');
  expect(r.rev).toContain('לא נמדד');
  expect(r.rev).toContain('אירוע פיילוט');
  expect(r.clients).toContain('נרשמו ב־30 הימים האחרונים');
  expect(r.storage).toContain('לא נמדד');
});

test('DASH-03: כל לחיץ מוביל בדיוק ליעד — לשוניות, אירוע, לקוח, חזרה, קישורים, ייצוא', async ({ page }) => {
  await openDashboard(page);
  const r = await page.evaluate(async () => {
    const out = {};
    // אירוע -> פירוט, חזרה -> רשימה, כפתור חזרה מוסתר ברשימה
    out.backHiddenInList = document.getElementById('adm-back-btn').style.display === 'none';
    await admShowEvent('STPAID1');
    out.eventDetail = document.getElementById('adm-body').textContent.includes('מנהלי אירוע')
      && document.getElementById('adm-back-btn').style.display === 'flex';
    admBack();
    out.backToList = document.getElementById('adm-body').textContent.includes('אירוע משולם')
      && document.getElementById('adm-back-btn').style.display === 'none';
    // קישור אורח מהדשבורד
    enterEventAsAdmin('STPAID1');
    out.guestLink = window.__opened[window.__opened.length - 1];
    // לקוח -> פירוט
    await admTab('clients');
    admShowClient('c@sim.test');
    out.clientDetail = document.getElementById('adm-body').textContent.includes('אירועים שפתח');
    admBack();
    // קישורים אישיים — יעדים מדויקים
    await admTab('links');
    const before = window.__opened.length;
    document.querySelectorAll('#adm-body button').forEach(b => {
      if (!b.textContent.includes('העתק קישור')) b.click();
    });
    out.links = window.__opened.slice(before);
    // דוחות — כל כפתור מייצא את הקובץ שלו
    await admTab('reports');
    const names = [];
    const origCreate = URL.createObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { names.push(this.download); };
    document.querySelectorAll('#adm-body button').forEach(b => b.click());
    HTMLAnchorElement.prototype.click = origClick;
    URL.createObjectURL = origCreate;
    out.exports = names;
    // כל לחיץ עם onclick בכל הלשוניות מצביע לפונקציה קיימת
    const tabs = ['events', 'clients', 'revenue', 'storage', 'alerts', 'reports', 'settings', 'links'];
    out.dead = [];
    for (const t of tabs) {
      await admTab(t);
      document.querySelectorAll('#adm-body [onclick]').forEach(el => {
        const h = el.getAttribute('onclick') || '';
        const fn = (h.match(/(?:^|;)\s*([A-Za-z_$][\w$]*)\s*\(/) || [])[1];
        if (fn && fn !== 'event' && typeof window[fn] !== 'function') out.dead.push(t + ':' + fn);
      });
    }
    return out;
  });
  expect(r.backHiddenInList).toBe(true);
  expect(r.eventDetail).toBe(true);
  expect(r.backToList).toBe(true);
  expect(r.guestLink).toBe('index.html?code=STPAID1');
  expect(r.clientDetail).toBe(true);
  expect(r.links).toContain('https://console.cloudinary.com/console');
  expect(r.links).toContain('https://console.firebase.google.com/project/snaptogether-e3fbf/overview');
  expect(r.links).toContain('https://github.com/usellouk-bot/snaptogether2');
  expect(r.links).toContain('https://console.firebase.google.com/project/snaptogether-e3fbf/authentication/users');
  expect(r.links.some(u => u.endsWith('/index.html'))).toBe(true);
  expect(r.exports).toEqual(expect.arrayContaining([
    'momenpix_events.csv', 'momenpix_clients.csv', 'momenpix_revenue.csv', 'momenpix_storage.csv']));
  expect(r.dead).toEqual([]);
});

test('DASH-04: לא־מנהל לא מפעיל טביעת אצבע בדשבורד ולא רואה נתונים', async ({ page }) => {
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.admTab === 'function');
  const r = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'regular1', isAnonymous: false, email: 'r@sim.test' };
    window.__store = { 'events/STX': { code: 'STX', name: 'סודי', ownerId: 'regular1', pilot: true } };
    const verified = await verifyAdminAccess(mpCurrentUser);
    const enrolled = await enrollBiometricLock();
    const tab = await admTab('events');
    return { verified, enrolled, tab, body: document.getElementById('adm-body').textContent };
  });
  expect(r.verified).toBe(false);
  expect(r.enrolled).toBe(false);
  expect(r.tab).toBe(false);
  expect(r.body).not.toContain('סודי');
});
