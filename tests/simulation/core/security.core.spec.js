/**
 * MomenPix — Security Simulation (CORE)
 * SEC-01: אדמין בלי הרשאת שרת לא נכנס לדשבורד (גם עם דגלי storage/DB role)
 * SEC-02: XSS — שם/טקסט זדוני מוצג כטקסט, לא רץ קוד
 * SEC-03: פיילוט חינמי פעיל לאורח בלי paid; מסך תשלום בלי כרטיס/קופון
 * Firebase מוחלף בסטאב משותף; שום שירות אמיתי לא נגע.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page, path = './') {
  await stubRoutes(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.renderHome === 'function');
}

test('SEC-01: אין רמז לדשבורד באפליקציה; בדף הנפרד בלי הרשאת שרת נחסם', async ({ page }) => {
  await openApp(page, './?screen=admin');
  await page.waitForTimeout(400);
  const publicReport = await page.evaluate(() => ({
    hasDashboard: !!document.getElementById('s-admin'),
    hasEntry: !!document.getElementById('btn-admin-entry'),
    hasFn: typeof window.openAdminDashboard === 'function' || typeof window.isAdminSession === 'function',
    textHint: /דשבורד|מנהל מערכת/.test(document.body.textContent),
    cur: S.cur,
  }));
  expect(publicReport).toEqual({ hasDashboard: false, hasEntry: false, hasFn: false, textHint: false, cur: 'home' });
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.isAdminSession === 'function');
  const flagResult = await page.evaluate(() => {
    sessionStorage.setItem('mp_admin_session', '1');
    localStorage.setItem('mp_admin_session', '1');
    localStorage.setItem('mp_admin_email', 'owner@sim.test');
    DB.currentUser = { name: 'x', email: 'owner@sim.test', role: 'admin' };
    return isAdminSession();
  });
  expect(flagResult).toBe(false);
  await page.fill('#adm-email', 'owner@sim.test');
  await page.fill('#adm-pass', 'some-pass');
  const ok = await page.evaluate(() => doAdmLogin());
  expect(ok).toBe(false);
  await expect(page.locator('#adm-dash')).toBeHidden();
  await expect(page.locator('#adm-err')).toContainText('אין הרשאת מנהל מערכת');
  const after = await page.evaluate(() => ({
    isAdmin: isAdminSession(),
    user: mpCurrentUser ? mpCurrentUser.uid : null,
  }));
  expect(after.isAdmin).toBe(false);
  expect(after.user).toBe(null);
});

test('SEC-02: XSS — welcomeText/שם אירוע/צ׳אט זדוניים לא מריצים קוד', async ({ page }) => {
  await openApp(page);
  const evil = '<img src=x onerror="window.__xss=1">';
  const result = await page.evaluate((evil) => {
    window.__xss = 0;
    S.ev = { code: 'STEVIL', name: evil, date: '2027-01-15', startTime: '19:00',
      welcomeText: evil, pilot: true, paid: false };
    renderWlc();
    const wlc = document.getElementById('wlc-msg');
    const wlcHasImg = !!wlc.querySelector('img');
    const wlcText = wlc.textContent;
    const list = document.createElement('div');
    document.body.appendChild(list);
    _renderEventsList(list, [{ code: 'STEVIL', name: evil, date: evil, startTime: '19:00', pilot: true }]);
    const listHasImg = !!list.querySelector('img');
    S.chatLog = [{ senderName: evil, text: evil, createdAtMs: Date.now() }];
    renderChatLog();
    const chat = document.getElementById('chat-log');
    const chatHasImg = !!chat.querySelector('img');
    return { xss: window.__xss, wlcHasImg, wlcText, listHasImg, chatHasImg,
      escOut: esc(evil), safeJs: safeMediaUrl('javascript:alert(1)'),
      safeHttps: safeMediaUrl('https://res.cloudinary.com/x/image/upload/a.jpg') };
  }, evil);
  await page.waitForTimeout(300);
  const xssAfter = await page.evaluate(() => window.__xss);
  expect(xssAfter).toBe(0);
  expect(result.wlcHasImg).toBe(false);
  expect(result.wlcText).toContain('<img');
  expect(result.listHasImg).toBe(false);
  expect(result.chatHasImg).toBe(false);
  expect(result.escOut).not.toContain('<img');
  expect(result.safeJs).toBe('');
  expect(result.safeHttps).toContain('https://');
});

test('SEC-03: פיילוט פעיל לאורח בלי paid; תשלום בלי כרטיס ובלי קופון', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    window.__eventDoc = {
      code: 'STPILOT', name: 'פיילוט', date: '2027-01-15', startTime: '19:00',
      endTime: '23:00', ownerId: 'some-owner', paid: false, pilot: true,
      free: true, freePlan: true, welcomeText: 'ברוכים הבאים',
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud',
        uploadPreset: 'owner-preset', folder: 'pilot' },
    };
    const hyd = await hydrateEvFromFirestore('STPILOT');
    const limit = getPhotoLimit();
    renderPay();
    const payHtml = document.getElementById('pay-wrap').innerHTML;
    const hasCard = !!document.getElementById('cn');
    S.ev.paid = false;
    doPay(299);
    applyC();
    return { ok: hyd.ok, paid: S.ev.paid, pilot: S.ev.pilot,
      limitInf: limit === Infinity, hasCard,
      payMentionsPilot: payHtml.includes('פיילוט חינמי'),
      couponOk: S.couponOk };
  });
  expect(result.ok).toBe(true);
  expect(result.paid).toBe(false);
  expect(result.pilot).toBe(true);
  expect(result.limitInf).toBe(true);
  expect(result.hasCard).toBe(false);
  expect(result.payMentionsPilot).toBe(true);
  expect(result.couponOk).toBe(false);
});

test('SEC-04: admin.html הוא דשבורד נפרד עם כניסת Firebase, בלי קישור מהאפליקציה', async ({ page }) => {
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.doAdmLogin === 'function');
  const report = await page.evaluate(() => ({
    hasLogin: !!document.getElementById('adm-email') && !!document.getElementById('adm-pass'),
    dashHidden: document.getElementById('adm-dash').style.display === 'none',
    appAdminLink: !!document.querySelector('a[href="index.html?screen=admin"]'),
    flag: sessionStorage.getItem('mp_admin_session'),
  }));
  expect(report.hasLogin).toBe(true);
  expect(report.dashHidden).toBe(true);
  expect(report.appAdminLink).toBe(false);
  expect(report.flag).toBe(null);
});

test('SEC-05: כפתורים עם קוד/אימייל זדוני לא מריצים קוד; קודים חזקים', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(() => {
    window.__xss = 0;
    const evilCode = "x');window.__xss=1;//";
    const list = document.createElement('div');
    document.body.appendChild(list);
    _renderEventsList(list, [{ code: evilCode, name: 'אירוע', date: '2027-01-15', pilot: true }]);
    list.querySelector('.ev-card').click();
    const codes = Array.from({ length: 50 }, () => makeCode());
    return { xss: window.__xss,
      codesOk: codes.every(c => /^ST[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(c)),
      inviteLen: secureRandomCode(16).length,
      argRoundTrip: decodeURIComponent(escJsArg(evilCode)) === evilCode };
  });
  await page.waitForTimeout(200);
  expect(result.xss).toBe(0);
  expect(result.codesOk).toBe(true);
  expect(result.inviteLen).toBe(16);
  expect(result.argRoundTrip).toBe(true);
});

test('SEC-06: תור — כשל רישום שומר פריט, הצלחה מסירה, בלי העלאה כפולה לענן', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'sim-guest', isAnonymous: true };
    S.isGuest = true;
    S.ev = { code: 'STOTHER', name: 'אירוע אחר' };
    window.__cloudCalls = 0;
    window.__registeredTo = [];
    let failFirst = true;
    window.uploadToCloudinary = async () => { window.__cloudCalls++;
      return { url: 'https://res.cloudinary.com/sim/image/upload/p.jpg', uploadedAt: new Date().toISOString() }; };
    window.fbSavePhoto = async (eventCode) => {
      if (failFirst) { failFirst = false; throw new Error('network'); }
      window.__registeredTo.push(eventCode);
      return 'photo-id';
    };
    uploadQueue = [{ dataURL: 'data:image/jpeg;base64,x', ts: '2027-01-15T19:00:00.000Z#ABCD1234',
      capturedAt: '2027-01-15T19:00:00.000Z', eventCode: 'STREAL1', uploaderName: 'אורח',
      eventStartMs: Date.now() - 3600000, eventEndMs: Date.now() + 3600000,
      storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'sim-preset', folder: 'ev' } }];
    await processUploadQueue();
    const afterFail = { queue: uploadQueue.length, cloudCalls: window.__cloudCalls,
      keptCloudUrl: !!(uploadQueue[0] && uploadQueue[0].cloudURL) };
    await processUploadQueue();
    return { afterFail, queueAfterOk: uploadQueue.length,
      cloudCallsTotal: window.__cloudCalls, registeredTo: window.__registeredTo };
  });
  expect(result.afterFail.queue).toBe(1);
  expect(result.afterFail.keptCloudUrl).toBe(true);
  expect(result.queueAfterOk).toBe(0);
  expect(result.cloudCallsTotal).toBe(1);
  expect(result.registeredTo).toEqual(['STREAL1']);
});

test('SEC-07: בעל אירוע מסתיר/מחזיר ומוחק תמונה מהגלריה', async ({ page }) => {
  await openApp(page);
  const result = await page.evaluate(async () => {
    window.confirm = () => true;
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test' };
    DB.currentUser = { name: 'Owner', email: 'owner@sim.test', role: 'owner' };
    S.isGuest = false;
    S.ev = { code: 'STOWN1', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    const url = 'https://res.cloudinary.com/sim/image/upload/p.jpg';
    window.eventPhotos = { STOWN1: [{ id: 'photo-1', url, cloudUrl: url,
      ts: new Date().toISOString(), uploaderName: 'אורח', uploaderUid: 'g1',
      hiddenFromProjection: false, type: 'image' }] };
    _renderGalleryPhotos(window.eventPhotos.STOWN1);
    const grid = document.getElementById('gal-grid');
    const buttons = grid.querySelectorAll('button').length;
    hideFromProjection('photo-1', '', true);
    await new Promise(r => setTimeout(r, 300));
    const hiddenAfter = window.eventPhotos.STOWN1[0].hiddenFromProjection;
    hideFromProjection('photo-1', '', false);
    await new Promise(r => setTimeout(r, 300));
    const hiddenAfterUnhide = window.eventPhotos.STOWN1[0].hiddenFromProjection;
    await deleteGalleryPhoto(0);
    const saved = window.__savedDocs;
    return { buttons, hiddenAfter, hiddenAfterUnhide,
      localAfterDelete: window.eventPhotos.STOWN1.length,
      deletedOnServer: saved.some(d => d.deleted && d.id === 'photo-1'),
      hideUpdates: saved.filter(d => d.update && d.data && 'hiddenFromProjection' in d.data)
        .map(d => d.data.hiddenFromProjection) };
  });
  expect(result.buttons).toBe(2);
  expect(result.hiddenAfter).toBe(true);
  expect(result.hiddenAfterUnhide).toBe(false);
  expect(result.hideUpdates).toEqual([true, false]);
  expect(result.deletedOnServer).toBe(true);
  expect(result.localAfterDelete).toBe(0);
});
