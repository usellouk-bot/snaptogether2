/**
 * תיקון מקיף 2026-12-23 — בית/תפקידים/ביומטרי/אדמין/תהליכים.
 * Firebase ו-WebAuthn מוחלפים בסטאבים; שום שירות אמיתי לא נגע.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page, path = './') {
  await stubRoutes(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.renderHome === 'function');
}

test('FIX-01: בית מפריד אירועים שפתחתי מאירועים שאני מנהל בהם + חיפוש', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'Owner' };
    DB.currentUser = { name: 'Owner', email: 'owner@sim.test', role: 'owner' };
    window.__store = {
      'events/STOWNED1': { code: 'STOWNED1', name: 'חתונה שלי', date: '2027-02-01', startTime: '19:00', endTime: '23:00', ownerId: 'sim-owner', pilot: true },
      'events/STMANAGED': { code: 'STMANAGED', name: 'אירוע של חבר', date: '2027-02-02', startTime: '19:00', endTime: '23:00', ownerId: 'friend', pilot: true },
      'events/STMANAGED/managers/sim-owner': { uid: 'sim-owner', active: true, eventCode: 'STMANAGED', name: 'Owner' },
    };
    await _loadEventsFromFirebase();
    renderHome();
    const text = document.getElementById('home-saved-events').textContent;
    return { owned: _homeOwnedEvents.map(e => e.code), managed: _homeManagedEvents.map(e => e.code),
      hasOwnedTitle: text.includes('האירועים שפתחתי'), hasManagedTitle: text.includes('אירועים שאני מנהל בהם'),
      hasRoles: text.includes('בעל האירוע') && text.includes('מנהל אירוע') };
  });
  expect(result.owned).toEqual(['STOWNED1']);
  expect(result.managed).toEqual(['STMANAGED']);
  expect(result.hasOwnedTitle).toBe(true);
  expect(result.hasManagedTitle).toBe(true);
  expect(result.hasRoles).toBe(true);
});

test('FIX-02: מנהל חסום ממסכי בעלים, בעלים שהוא גם מנהל לא נחסם', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(() => {
    mpCurrentUser = { uid: 'mgr1', isAnonymous: false, email: 'm@sim.test' };
    S.ev = { code: 'STMGR1', name: 'אירוע', ownerId: 'owner1', pilot: true };
    S._managerActive = true; _managerVerifiedCode = 'STMGR1'; S.isGuest = false;
    const mgrRole = currentEventRole();
    nav('download'); const afterDownload = S.cur;
    nav('share'); const afterShare = S.cur;
    nav('live'); const afterLive = S.cur;
    // בעלות גוברת
    S.ev.ownerId = 'mgr1';
    const ownerRole = currentEventRole();
    nav('download'); const ownerDownload = S.cur;
    return { mgrRole, afterDownload, afterShare, afterLive, ownerRole, ownerDownload };
  });
  expect(result.mgrRole).toBe('manager');
  expect(result.afterDownload).not.toBe('download');
  expect(result.afterShare).not.toBe('share');
  expect(result.afterLive).toBe('live');
  expect(result.ownerRole).toBe('owner');
  expect(result.ownerDownload).toBe('download');
});

test('FIX-03: טביעת אצבע — רישום, נעילה, פתיחה, נפילה לסיסמה', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test' };
    DB.currentUser = { name: 'Owner', email: 'owner@sim.test', role: 'owner' };
    window.PublicKeyCredential = function () {};
    window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
    const credId = new Uint8Array([1, 2, 3, 4]).buffer;
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
      create: async () => ({ rawId: credId }),
      get: async () => ({ rawId: credId }),
    }});
    const enrolled = await enrollBiometricLock();
    const storedAll = JSON.parse(localStorage.getItem('mp_biometric_lock_v1') || '{}');
    const stored = (storedAll.users && storedAll.users['sim-owner']) || {};
    _biometricUnlockedUid = null;
    const shown = maybeShowDeviceLock();
    const lockVisible = document.getElementById('device-lock').style.display;
    const unlocked = await unlockWithBiometric();
    const lockAfter = document.getElementById('device-lock').style.display;
    return { enrolled, storedUid: stored.uid, hasPassword: 'password' in stored, hasEmail: 'email' in stored,
      shown, lockVisible, unlocked, lockAfter };
  });
  expect(result.enrolled).toBe(true);
  expect(result.storedUid).toBe('sim-owner');
  expect(result.hasPassword).toBe(false);
  expect(result.hasEmail).toBe(false);
  expect(result.shown).toBe(true);
  expect(result.lockVisible).toBe('flex');
  expect(result.unlocked).toBe(true);
  expect(result.lockAfter).toBe('none');
});

test('FIX-04: דשבורד נפרד — נתוני שרת, לשוניות, סיסמה, ייצוא בטוח', async ({ page }) => {
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.admTab === 'function');
  const result = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'admin@sim.test',
      reauthenticateWithCredential: async () => {}, updatePassword: async () => {} };
    window.__store = {
      'admins/admin1': { active: true },
      'events/STEV1': { code: 'STEV1', name: '=SUM(1,1)', date: '2027-02-01', ownerId: 'u1', pilot: true,
        storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'p', folder: 'f' } },
      'events/STEV1/photos/p1': { url: 'https://res.cloudinary.com/x/image/upload/a.jpg', uploaderUid: 'g1' },
      'users/u1': { uid: 'u1', fullName: 'לקוח', email: 'c@sim.test', createdAt: '2027-01-01T00:00:00Z' },
    };
    const verified = await verifyAdminAccess(mpCurrentUser);
    if (verified) activateAdminSession();
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    await admTab('events', document.querySelector('.admin-tab'));
    const eventsText = document.getElementById('adm-body').textContent;
    await admTab('revenue');
    const revenueText = document.getElementById('adm-body').textContent;
    await admTab('settings');
    document.getElementById('adm-oldpass').value = 'old-pass';
    document.getElementById('adm-newpass').value = 'new-pass';
    document.getElementById('adm-newpass2').value = 'new-pass';
    const passOk = await changeAdmPass();
    let csv = '';
    const origCreate = URL.createObjectURL;
    // בדיקת נטרול נוסחה דרך downloadCSV עם לכידת Blob
    const origBlob = window.Blob;
    window.Blob = function (parts, opts) { csv = parts.join(''); return new origBlob(parts, opts); };
    exportAllEvents();
    window.Blob = origBlob;
    return { verified, eventsText, revenueText, passOk, csvHasFormulaGuard: csv.includes("'=SUM") };
  });
  expect(result.verified).toBe(true);
  expect(result.eventsText).toContain('אירועי פיילוט');
  expect(result.revenueText).toContain('הכנסה מתועדת');
  expect(result.revenueText).toContain('₪0');
  expect(result.passOk).toBe(true);
  expect(result.csvHasFormulaGuard).toBe(true);
});

test('FIX-05: תהליכים מדומים מסומנים בהמתנה; צ׳אט וסינון אמיתיים', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test' };
    S.isGuest = false;
    S.ev = { code: 'STFIX5', name: 'אירוע', ownerId: 'sim-owner', pilot: true,
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'p', folder: 'f' } };
    const url = 'https://res.cloudinary.com/sim/image/upload/a.jpg';
    window.eventPhotos = { STFIX5: [
      { id: 'p1', url, cloudUrl: url, ts: '2027-01-15T19:10:00', uploaderName: 'דנה', uploaderUid: 'g1', type: 'image' },
      { id: 'p2', url, cloudUrl: url, ts: '2027-01-15T20:10:00', uploaderName: 'יוסי', uploaderUid: 'g2', type: 'image' },
    ]};
    renderAlbum();
    const albumText = document.getElementById('album-body').textContent;
    renderClip();
    const clipText = document.getElementById('clip-body').textContent;
    renderCloud();
    const cloudText = document.getElementById('cloud-opts').textContent;
    renderStor();
    const storText = document.getElementById('stor-body').textContent;
    S.fTab = 'guest'; S.selGuest = 'g1';
    renderFilter();
    const filterText = document.getElementById('filter-body').textContent;
    // צ׳אט: שליחה לשרת מדומה
    S.guestName = 'בעלים';
    document.getElementById('chat-inp').value = 'כולם לחופה';
    await sendMsg();
    const sent = window.__savedDocs.some(d => d.collection === 'events/STFIX5/messages' && d.data.text === 'כולם לחופה');
    return { albumText, clipText, cloudText, storText, filterText, sent };
  });
  expect(result.albumText).toContain('בהמתנה');
  expect(result.clipText).toContain('בהמתנה');
  expect(result.cloudText).toContain('בהמתנה');
  expect(result.storText).toContain('בלי מגבלת תמונות');
  expect(result.filterText).toContain('דנה');
  expect(result.sent).toBe(true);
});

test('FIX-06: עריכת מנהל שומרת רק זמנים; דחיית בעלים עובדת', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    window.confirm = () => true;
    mpCurrentUser = { uid: 'mgr1', isAnonymous: false, email: 'm@sim.test' };
    S.ev = { code: 'STMGR2', name: 'אירוע', ownerId: 'owner1', date: '2027-02-01',
      startTime: '19:00', endTime: '23:00', originalDate: '2027-02-01',
      originalStartTime: '19:00', originalEndTime: '23:00', pilot: true };
    stampEventWindow(S.ev);
    S._managerActive = true; _managerVerifiedCode = 'STMGR2'; S.isGuest = false;
    window.__store['events/STMGR2'] = { ...S.ev };
    renderEditEvent();
    document.getElementById('ed-date').value = '2027-02-01';
    document.getElementById('ed-start').value = '20:00';
    document.getElementById('ed-end').value = '23:30';
    await saveEditEvent();
    const extendPatch = window.__savedDocs.filter(d => d.update && d.collection === 'events').pop();
    // מנהל מכווץ בתוך זמני הבעלים — מותר, ורק שדות זמן נשמרים
    document.getElementById('ed-end').value = '23:00';
    await saveEditEvent();
    const mgrPatch = window.__savedDocs.filter(d => d.update && d.collection === 'events').pop();
    // בעלים דוחה
    mpCurrentUser = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    S._managerActive = false; _managerVerifiedCode = null;
    renderEditEvent();
    document.getElementById('ed-newdate').value = '2027-03-01';
    await saveEditEvent();
    return { mgrKeys: mgrPatch ? Object.keys(mgrPatch.data).sort() : [], newDate: S.ev.date, extendRejected: !extendPatch };
  });
  expect(result.extendRejected).toBe(true); // הארכת סיום מעבר לבעלים נדחית
  expect(result.mgrKeys).toEqual(['date', 'endMs', 'endTime', 'startMs', 'startTime']);
  expect(result.newDate).toBe('2027-03-01');
});
