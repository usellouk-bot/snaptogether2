/**
 * אורח זכור + סמל מסך בית 2026-12-29 — חזרה ישר למצלמה בלי קוד,
 * ניסוח "רק קישור", אירוע שהסתיים חסום, אורח רק לאירוע שלו.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page) {
  await stubRoutes(page);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.rememberGuestEvent === 'function');
}

function eventDoc(page, ended) {
  return page.evaluate((isEnded) => {
    const d = new Date();
    if (isEnded) d.setDate(d.getDate() - 2);
    const iso = d.toISOString().slice(0, 10);
    window.__eventDoc = { code: 'EVGUEST1', name: 'אירוע אורח', date: iso,
      startTime: '00:00', endTime: '23:59', pilot: true, ownerId: 'someone-else',
      storage: { provider: 'cloudinary', cloudName: 'x', uploadPreset: 'y', folder: 'momenpix' } };
    localStorage.setItem('mp_guest_event', JSON.stringify({
      code: 'EVGUEST1', name: 'אירוע אורח', guestName: 'אורח בדיקה', guestPhone: '', savedAt: Date.now() }));
    localStorage.setItem('mp_guest_name', 'אורח בדיקה');
  }, ended);
}

test('GUEST-01: אורח זכור חוזר מהקישור ישר למצלמה בלי רישום מחדש', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, false);
  await page.evaluate(() => {
    history.replaceState({}, '', './?code=EVGUEST1');
    handleDeepLink();
  });
  await page.waitForFunction(() => S.cur === 'camera' && S.isGuest === true);
  const r = await page.evaluate(() => ({
    guestName: S.guestName, code: S.ev.code,
    remembered: JSON.parse(localStorage.getItem('mp_guest_event')),
    allowed: GUEST_ALLOWED.slice(),
  }));
  expect(r.guestName).toBe('אורח בדיקה');
  expect(r.code).toBe('EVGUEST1');
  expect(r.remembered.code).toBe('EVGUEST1');
  expect(r.allowed).not.toContain('download');
});

test('GUEST-02: כפתור מסך הבית עם ניסוח "רק קישור, לא מוריד אפליקציה"', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, false);
  const r = await page.evaluate(async () => {
    S.isGuest = true;
    S.ev = Object.assign({}, window.__eventDoc);
    S.guestName = 'אורח בדיקה';
    nav('welcome');
    const card = document.getElementById('wlc-install-card');
    const btn = document.getElementById('btn-add-home');
    let prompted = false;
    _mpInstallPrompt = { prompt: () => { prompted = true; },
      userChoice: Promise.resolve({ outcome: 'accepted' }) };
    await addToHomeScreen();
    return { visible: card.style.display !== 'none', btnText: btn.textContent,
      cardText: card.textContent, prompted,
      manifest: document.getElementById('pwa-manifest').href.slice(0, 5) };
  });
  expect(r.visible).toBe(true);
  expect(r.btnText).toContain('הוסף למסך הבית');
  expect(r.cardText).toContain('זה רק קישור על מסך הבית, לא מוריד אפליקציה');
  expect(r.prompted).toBe(true);
  expect(r.manifest).toBe('blob:');
});

test('GUEST-03: אירוע שהסתיים — הסמל לא פותח צילום ומוצג שהסתיים', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, true);
  await page.evaluate(() => {
    history.replaceState({}, '', './?code=EVGUEST1');
    handleDeepLink();
  });
  await page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  const r = await page.evaluate(() => ({
    endedVisible: document.getElementById('wlc-ended').style.display,
    endedText: document.getElementById('wlc-ended').textContent,
    startVisible: document.getElementById('wlc-start-btn').style.display,
    installVisible: document.getElementById('wlc-install-card').style.display,
    canCapture: canCaptureNow(),
  }));
  expect(r.endedVisible).toBe('flex');
  expect(r.endedText).toContain('האירוע הסתיים');
  expect(r.startVisible).toBe('none');
  expect(r.installVisible).toBe('none');
  expect(r.canCapture).toBe(false);
});

test('GUEST-04: אורח זכור לא מקבל גישה להורדת גלריה או לאירוע אחר', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, false);
  const r = await page.evaluate(async () => {
    history.replaceState({}, '', './?code=EVGUEST1');
    handleDeepLink();
    await new Promise(res => setTimeout(res, 800));
    const before = S.cur;
    nav('download');
    const afterDownload = S.cur;
    nav('share');
    return { before, afterDownload, afterShare: S.cur, code: S.ev.code };
  });
  expect(r.before).toBe('camera');
  expect(r.afterDownload).toBe('camera');
  expect(r.afterShare).toBe('camera');
  expect(r.code).toBe('EVGUEST1');
});
