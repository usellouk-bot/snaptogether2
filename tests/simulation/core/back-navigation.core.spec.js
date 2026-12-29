/**
 * לחצן חזור של המכשיר 2026-12-29 — חזור לדף הקודם בתוך האפליקציה
 * ובתוך לוח הבקרה; בשורש לחיצה כפולה כדי לצאת/לנעול.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page, path = './') {
  await stubRoutes(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.renderHome === 'function' || typeof window.admTab === 'function');
}

test('BACK-01: חזור מהמכשיר מחזיר לדף הקודם באפליקציה', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { nav('login'); nav('register'); });
  await page.waitForFunction(() => S.cur === 'register');
  await page.goBack();
  await page.waitForFunction(() => S.cur === 'login');
  await page.goBack();
  await page.waitForFunction(() => S.cur === 'home');
  expect(await page.evaluate(() => S.hist)).toEqual(['home']);
});

test('BACK-02: בשורש לחיצה ראשונה מזהירה ולא יוצאת, שנייה נועלת עם טביעה', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    auth.currentUser = mpCurrentUser;
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      owner1: { uid: 'owner1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'owner1';
    window.__authCalls.length = 0;
  });
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת'));
  expect(await page.evaluate(() => isDeviceLocked())).toBe(false);
  await page.goBack();
  await page.waitForFunction(() => isDeviceLocked());
  const r = await page.evaluate(() => ({
    calls: window.__authCalls.slice(),
    lockVisible: document.getElementById('device-lock').style.display,
    stillUser: !!auth.currentUser,
  }));
  expect(r.calls.filter(c => c[0] === 'signOut')).toEqual([]);
  expect(r.lockVisible).toBe('flex');
  expect(r.stillUser).toBe(true);
});

test('BACK-03: חזור סוגר תמונה פתוחה בגלריה לפני ניווט', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    nav('login');
    document.getElementById('lb').classList.add('open');
  });
  await page.goBack();
  await page.waitForFunction(() => !document.getElementById('lb').classList.contains('open'));
  expect(await page.evaluate(() => S.cur)).toBe('login');
});

test('BACK-04: לוח בקרה — חזור בין לשוניות ומפרטי אירוע לרשימה', async ({ page }) => {
  await openApp(page, './admin.html');
  await page.evaluate(async () => {
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'a@sim.test' };
    auth.currentUser = mpCurrentUser;
    _adminVerifiedUid = 'admin1';
    _biometricUnlockedUid = 'admin1';
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    _admData = { events: [{ code: 'EV1', name: 'אירוע בדיקה', date: '2026-12-29', ownerId: 'u1' }],
      users: [{ uid: 'u1', email: 'c@sim.test', fullName: 'לקוח' }],
      photoCounts: { EV1: 0 }, loadedAt: Date.now(), error: '' };
    _admCurrentTab = 'events'; admCurrentView = 'list'; _admNavHist = [];
    _admTabRender('events');
  });
  // מעבר לשונית בלחיצת משתמש, ואז חזור מהמכשיר
  await page.evaluate(() => admTab('clients', document.querySelectorAll('.admin-tab')[1]));
  await page.waitForFunction(() => _admCurrentTab === 'clients');
  await page.goBack();
  await page.waitForFunction(() => _admCurrentTab === 'events' && admCurrentView === 'list');
  // פרטי אירוע, ואז חזור לרשימה
  await page.evaluate(() => admShowEvent('EV1'));
  await page.waitForFunction(() => admCurrentView === 'event');
  await page.goBack();
  await page.waitForFunction(() => admCurrentView === 'list' && _admCurrentTab === 'events');
});

test('BACK-05: לוח בקרה בשורש — לחיצה ראשונה מזהירה, שנייה נועלת', async ({ page }) => {
  await openApp(page, './admin.html');
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'a@sim.test' };
    auth.currentUser = mpCurrentUser;
    _adminVerifiedUid = 'admin1';
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      admin1: { uid: 'admin1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'admin1';
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    _admCurrentTab = 'events'; admCurrentView = 'list'; _admNavHist = [];
    window.__authCalls.length = 0;
  });
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת'));
  expect(await page.evaluate(() => isDeviceLocked())).toBe(false);
  await page.goBack();
  await page.waitForFunction(() => isDeviceLocked());
  expect(await page.evaluate(() => window.__authCalls.filter(c => c[0] === 'signOut'))).toEqual([]);
});

test('BACK-06: מסך בית באפליקציה — שומר נדחף שוב בלחיצת משתמש, חזור מזהיר ולא סוגר', async ({ page }) => {
  await openApp(page);
  const before = await page.evaluate(() => history.length);
  // לחיצת משתמש אמיתית במסך הבית (כמו פתיחה בטביעה/נגיעה)
  await page.mouse.click(20, 20);
  await page.waitForFunction((n) => history.length === n + 1, before);
  expect(await page.evaluate(() => _mpGuardArmedByUser)).toBe(true);
  // לחיצה נוספת לא מערימה עוד רשומות
  await page.mouse.click(20, 20);
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת'));
  expect(await page.evaluate(() => S.cur)).toBe('home');
});

test('BACK-07: חזור, המתנה, חזור שוב בלי נגיעה — עדיין מזהיר ולא סוגר', async ({ page }) => {
  await openApp(page);
  await page.mouse.click(20, 20);
  await page.waitForFunction(() => _mpGuardArmedByUser);
  const len = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) {
    await page.goBack();
    await page.waitForFunction(() =>
      document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת')
      && history.state && history.state.mpBackGuard >= _mpGuardTopId);
    expect(await page.evaluate(() => S.cur)).toBe('home');
    // אין ערימת רשומות: אותו שומר נדרך מחדש בחזרה קדימה
    expect(await page.evaluate(() => history.length)).toBe(len);
    await page.waitForTimeout(2100);
  }
});

test('BACK-08: חזור כפול מהיר אחרי אזהרה קודמת — נועל בטביעה', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'owner1', isAnonymous: false, email: 'o@sim.test' };
    auth.currentUser = mpCurrentUser;
    localStorage.setItem('mp_biometric_lock_v1', JSON.stringify({ users: {
      owner1: { uid: 'owner1', credentialId: 'AQID', createdAt: '', transports: ['internal'] } } }));
    _biometricUnlockedUid = 'owner1';
  });
  await page.mouse.click(20, 20);
  await page.waitForFunction(() => _mpGuardArmedByUser);
  // אזהרה ראשונה, המתנה שתפוג, אזהרה שנייה בלי נגיעה, ואז חזור מהיר = נעילה
  await page.goBack();
  await page.waitForFunction(() =>
    document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת')
    && history.state && history.state.mpBackGuard >= _mpGuardTopId);
  await page.waitForTimeout(2100);
  await page.goBack();
  await page.waitForFunction(() =>
    document.getElementById('toast').textContent.includes('לחץ שוב כדי לצאת')
    && history.state && history.state.mpBackGuard >= _mpGuardTopId);
  expect(await page.evaluate(() => isDeviceLocked())).toBe(false);
  await page.goBack();
  await page.waitForFunction(() => isDeviceLocked());
  expect(await page.evaluate(() => S.cur)).toBe('home');
});
