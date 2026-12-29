/**
 * טביעת אצבע חובה 2026-12-29 — חיבור נשמר, אורח לא דורס בעלים,
 * יציאה נועלת, צביטה לא מגדילה חלון. Firebase/WebAuthn מדומים בלבד.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page, path = './') {
  await stubRoutes(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.renderHome === 'function' || typeof window.admTab === 'function');
}

test('BIO-01: persistence LOCAL נקבע, אורח לא דורס בעלים מחובר', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    await mpPersistencePromise; await mpWaitAuthReady();
    const owner = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    auth.currentUser = owner; mpCurrentUser = owner;
    window.__authCalls.length = 0;
    const got = await ensureGuestAuth();
    return { calls: window.__authCalls.slice(), sameUser: got === owner,
      persistence: window.__authCalls };
  });
  expect(r.sameUser).toBe(true);
  expect(r.calls.filter(c => c[0] === 'anon')).toEqual([]);
});

test('BIO-02: יציאה עם טביעה פעילה נועלת ולא מתנתקת', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    window.confirm = () => true;
    mpCurrentUser = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    auth.currentUser = mpCurrentUser;
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      owner1: { uid: 'owner1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'owner1';
    window.__authCalls.length = 0;
    await doSignOut();
    return { calls: window.__authCalls.slice(), locked: isDeviceLocked(),
      lockVisible: document.getElementById('device-lock').style.display,
      stillUser: !!auth.currentUser };
  });
  expect(r.calls.filter(c => c[0] === 'signOut')).toEqual([]);
  expect(r.locked).toBe(true);
  expect(r.lockVisible).toBe('flex');
  expect(r.stillUser).toBe(true);
});

test('BIO-03: מעבר לרקע נועל מחדש', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      owner1: { uid: 'owner1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'owner1';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    return { unlockedUid: _biometricUnlockedUid, locked: isDeviceLocked() };
  });
  expect(r.unlockedUid).toBe(null);
  expect(r.locked).toBe(true);
});

test('BIO-04: דשבורד — יציאה עם טביעה נועלת, בלי התנתקות', async ({ page }) => {
  await openApp(page, './admin.html');
  const r = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'a@sim.test' };
    auth.currentUser = mpCurrentUser;
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      admin1: { uid: 'admin1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'admin1';
    window.__authCalls.length = 0;
    await admLogout();
    return { calls: window.__authCalls.slice(), locked: isDeviceLocked(), stillUser: !!auth.currentUser };
  });
  expect(r.calls.filter(c => c[0] === 'signOut')).toEqual([]);
  expect(r.locked).toBe(true);
  expect(r.stillUser).toBe(true);
});

test('PINCH-01: touch-action חוסם צביטת חלון, גלריה שומרת זום', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => ({
    body: getComputedStyle(document.body).touchAction,
    lb: getComputedStyle(document.getElementById('lb-img-wrapper')).touchAction,
    viewport: document.querySelector('meta[name=viewport]').content,
  }));
  expect(r.body).toContain('pan-x');
  expect(r.body).not.toContain('pinch-zoom');
  expect(r.lb).toBe('none');
  expect(r.viewport).toContain('user-scalable=no');
});
