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
      code: 'EVGUEST1', name: 'אירוע אורח', guestName: 'אורח בדיקה', guestPhone: '050-1234567', savedAt: Date.now() }));
    localStorage.setItem('mp_guest_name', 'אורח בדיקה');
    localStorage.setItem('mp_guest_phone', '0501234567');
    window.__store = window.__store || {};
    window.__store['events/EVGUEST1/approvedGuests/ph_4e68ac7e32c30c0a0a2a1052753123b8d6cde4a39e8e04e39c36d070e253b620'] =
      { eventCode: 'EVGUEST1', label: 'אורח בדיקה', phoneLast4: '4567',
        addedBy: 'someone-else', addedByRole: 'owner', createdAtMs: Date.now() };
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

test('GUEST-05: חזרה מהסמל בכתובת בלי קוד — ישר למצלמה עם שם וטלפון', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, false);
  await page.evaluate(() => { history.replaceState({}, '', './'); handleDeepLink(); });
  await page.waitForFunction(() => S.cur === 'camera' && S.isGuest === true);
  const r = await page.evaluate(() => ({ name: S.guestName, code: S.ev.code, url: location.search }));
  expect(r.name).toBe('אורח בדיקה');
  expect(r.code).toBe('EVGUEST1');
  expect(r.url).toContain('code=EVGUEST1');
});

test('GUEST-06: חזרה מהסמל לאירוע שהסתיים בכתובת בלי קוד — הסתיים, לא מצלמה', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, true);
  await page.evaluate(() => { history.replaceState({}, '', './'); handleDeepLink(); });
  await page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  const r = await page.evaluate(() => ({
    ended: document.getElementById('wlc-ended').style.display,
    canCapture: canCaptureNow(),
  }));
  expect(r.ended).toBe('flex');
  expect(r.canCapture).toBe(false);
});

test('GUEST-07: פתיחת קישור לאירוע אחר לא דורסת את זיכרון האירוע הקודם', async ({ page }) => {
  await openApp(page);
  await eventDoc(page, false);
  const r = await page.evaluate(async () => {
    const d = new Date();
    window.__eventDoc = { code: 'OTHER99', name: 'אירוע אחר', date: d.toISOString().slice(0, 10),
      startTime: '00:00', endTime: '23:59', pilot: true, ownerId: 'someone-else',
      storage: { provider: 'cloudinary', cloudName: 'x', uploadPreset: 'y', folder: 'momenpix' } };
    history.replaceState({}, '', './?code=OTHER99');
    handleDeepLink();
    await new Promise(res => setTimeout(res, 1000));
    return { cur: S.cur, evCode: S.ev.code,
      remembered: JSON.parse(localStorage.getItem('mp_guest_event') || 'null') };
  });
  expect(r.cur).toBe('welcome');
  expect(r.evCode).toBe('OTHER99');
  expect(r.remembered.code).toBe('EVGUEST1');
});

test('GUEST-08: אייפון בלי חלון הוספה — הדרכה ידנית, רק קישור, כתובת עם קוד', async ({ page }) => {
  await stubRoutes(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.addToHomeScreen === 'function');
  const r = await page.evaluate(async () => {
    S.isGuest = true;
    S.ev = { code: 'EVGUEST1', name: 'אירוע אורח' };
    S.guestName = 'אורח בדיקה';
    _mpInstallPrompt = null;
    addToHomeScreen();
    await new Promise(res => setTimeout(res, 300));
    const t = document.querySelector('.toast, #toast, [class*=toast]');
    return { toast: t ? t.textContent : '', url: location.search };
  });
  expect(r.toast).toContain('הוסף למסך הבית');
  expect(r.toast).toContain('לא מוריד אפליקציה');
  expect(r.url).toContain('code=EVGUEST1');
});
