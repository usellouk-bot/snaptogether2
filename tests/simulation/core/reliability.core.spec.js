/**
 * MomenPix — Reliability Simulation (CORE), לילה חלק 2
 * REL-01 הזמנת מנהל מקצה לקצה (חד-פעמית, תפוגה, טרנזקציה)
 * REL-02 הסתרת תמונה מהקרנה מקצה לקצה + רענון
 * REL-03 גלריית אורח אחרי רענון (uploaderUid)
 * REL-04 תור העלאה: captureId ייחודי, public_id דטרמיניסטי, backoff, וידאו
 * REL-05 burst
 * REL-06 orderBy + pagination (200 החדשות, לא שרירותיות)
 * REL-07 Curator בלי שליפת אוסף
 * REL-08 מחיקה מדויקת לפי id, batch מעל 500, בלי הצלחה מזויפת
 * Firebase מוחלף בסטאב משותף; שום שירות אמיתי לא נגע.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page) {
  await stubRoutes(page);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.fbGetPhotos === 'function'
    && typeof window.claimManagerInvite === 'function');
  await page.waitForTimeout(600); // אתחול האפליקציה מסיים לפני מניפולציה
}

const tick = (page, ms = 350) => page.waitForTimeout(ms);

test('REL-01: הזמנת מנהל — יצירה, טעינה חד-פעמית בטרנזקציה, תפוגה', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    window.__eventDoc = { code: 'STREL1', name: 'אירוע', date: '2027-01-15',
      startTime: '19:00', endTime: '23:00', ownerId: 'sim-owner',
      paid: false, pilot: true };
    // בעלים יוצר הזמנה
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    DB.currentUser = { name: 'Owner', role: 'owner' };
    S.isGuest = false;
    S.ev = { code: 'STREL1', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    createManagerInviteUI();
    await new Promise(res => setTimeout(res, 200));
    const inviteKeys = Object.keys(window.__store)
      .filter(k => k.includes('/invites/MGR-'));
    const inviteKey = inviteKeys[0];
    const inviteCode = inviteKey.split('/').pop();
    const auditHasSecret = window.__savedDocs.some(d =>
      d.data && d.data.details && JSON.stringify(d.data.details).includes(inviteCode));
    // מוזמן טוען
    mpCurrentUser = { uid: 'mgr-1', isAnonymous: false, email: 'm@sim.test', displayName: 'Mgr' };
    DB.currentUser = { name: 'Mgr' };
    const ok1 = await claimManagerInvite(inviteCode, 'STREL1');
    const mgrRecord = window.__store['events/STREL1/managers/mgr-1'];
    const inviteAfter = window.__store[inviteKey];
    const isMgr = isManagerSession();
    // משתמש שני מנסה לטעון שוב — חד-פעמי
    mpCurrentUser = { uid: 'mgr-2', isAnonymous: false, email: 'm2@sim.test' };
    const ok2 = await claimManagerInvite(inviteCode, 'STREL1');
    const mgr2Record = window.__store['events/STREL1/managers/mgr-2'];
    // הזמנה פגה
    window.__store['events/STREL1/invites/MGR-EXPIRED'] = {
      code: 'MGR-EXPIRED', eventCode: 'STREL1', createdBy: 'sim-owner',
      claimed: false, claimedBy: null,
      expiresAt: new Date(Date.now() - 3600000).toISOString() };
    const okExpired = await claimManagerInvite('MGR-EXPIRED', 'STREL1');
    // אורח אנונימי לא טוען
    mpCurrentUser = { uid: 'anon-1', isAnonymous: true };
    const okAnon = await claimManagerInvite(inviteCode, 'STREL1');
    return { inviteCodeLen: inviteCode.length, auditHasSecret, ok1, isMgr,
      mgrActive: !!(mgrRecord && mgrRecord.active),
      claimed: !!(inviteAfter && inviteAfter.claimed && inviteAfter.claimedBy === 'mgr-1'),
      ok2, mgr2Record: !!mgr2Record, okExpired, okAnon };
  });
  expect(r.inviteCodeLen).toBe(20); // MGR- + 16
  expect(r.auditHasSecret).toBe(false);
  expect(r.ok1).toBe(true);
  expect(r.isMgr).toBe(true);
  expect(r.mgrActive).toBe(true);
  expect(r.claimed).toBe(true);
  expect(r.ok2).toBe(false);
  expect(r.mgr2Record).toBe(false);
  expect(r.okExpired).toBe(false);
  expect(r.okAnon).toBe(false);
});

test('REL-02: הסתרה מהקרנה — בעלים/מנהל, סינון הקרנה, לא חוזרת ברענון', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const u1 = 'https://res.cloudinary.com/sim/image/upload/hidden1.jpg';
    const u2 = 'https://res.cloudinary.com/sim/image/upload/visible2.jpg';
    window.__photosDocs = [
      { id: 'p1', url: u1, cloudUrl: u1, uploaderUid: 'g1', uploaderName: 'א',
        hiddenFromProjection: false, uploadedAt: 2000, capturedAt: '2027-01-15T19:01:00.000Z', type: 'image' },
      { id: 'p2', url: u2, cloudUrl: u2, uploaderUid: 'g2', uploaderName: 'ב',
        hiddenFromProjection: false, uploadedAt: 1000, capturedAt: '2027-01-15T19:00:00.000Z', type: 'image' },
    ];
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    DB.currentUser = { name: 'Owner', role: 'owner' };
    S.isGuest = false;
    S.ev = { code: 'STREL2', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    window.eventPhotos = { STREL2: [] };
    renderGallery();
    await new Promise(res => setTimeout(res, 300));
    const merged = window.eventPhotos.STREL2.map(p => [p.id, p.uploaderUid, p.hiddenFromProjection]);
    const hideOk = await hideFromProjection('p1', '', true);
    const serverHidden = window.__photosDocs.find(p => p.id === 'p1').hiddenFromProjection;
    // רענון עם עותק מקומי ישן (לא מוסתר, בלי uploaderUid) — השרת מנצח
    window.eventPhotos.STREL2 = [{ id: 'p1', url: u1, cloudUrl: u1,
      ts: '2027-01-15T19:01:00.000Z', hiddenFromProjection: false, uploaderUid: null, type: 'image' }];
    renderGallery();
    await new Promise(res => setTimeout(res, 300));
    const afterRefreshObj = window.eventPhotos.STREL2.find(p => p.id === 'p1');
    const afterRefresh = { hiddenFromProjection: afterRefreshObj.hiddenFromProjection,
      uploaderUid: afterRefreshObj.uploaderUid };
    // תצוגת הקרנה חיה מסננת מוסתרות
    S.liveLayout = '3x2';
    renderLiveGrid();
    await new Promise(res => setTimeout(res, 300));
    const liveHtml = document.getElementById('live-g').innerHTML;
    // מנהל יכול לבטל הסתרה
    mpCurrentUser = { uid: 'mgr-1', isAnonymous: false, email: 'm@sim.test' };
    S._managerActive = true; _managerVerifiedCode = 'STREL2';
    const unhideOk = await hideFromProjection('p1', '', false);
    const serverAfterUnhide = window.__photosDocs.find(p => p.id === 'p1').hiddenFromProjection;
    // אורח לא יכול להסתיר
    mpCurrentUser = { uid: 'g1', isAnonymous: true };
    S._managerActive = false; _managerVerifiedCode = null;
    const guestHide = await hideFromProjection('p2', '', true);
    return { merged, hideOk, serverHidden,
      refreshHidden: afterRefresh.hiddenFromProjection,
      refreshUid: afterRefresh.uploaderUid,
      liveHasHidden: liveHtml.includes('hidden1'), liveHasVisible: liveHtml.includes('visible2'),
      unhideOk, serverAfterUnhide, guestHide };
  });
  expect(r.merged).toContainEqual(['p1', 'g1', false]);
  expect(r.hideOk).toBe(true);
  expect(r.serverHidden).toBe(true);
  expect(r.refreshHidden).toBe(true);
  expect(r.refreshUid).toBe('g1');
  expect(r.liveHasHidden).toBe(false);
  expect(r.liveHasVisible).toBe(true);
  expect(r.unhideOk).toBe(true);
  expect(r.serverAfterUnhide).toBe(false);
  expect(r.guestHide).toBe(false);
});

test('REL-03: גלריית אורח אחרי רענון — רק תמונותיו, לפי uploaderUid', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const mine = 'https://res.cloudinary.com/sim/image/upload/mine.jpg';
    const other = 'https://res.cloudinary.com/sim/image/upload/other.jpg';
    window.__photosDocs = [
      { id: 'pm', url: mine, cloudUrl: mine, uploaderUid: 'guest-1', uploaderName: 'אני',
        hiddenFromProjection: false, uploadedAt: 2000, capturedAt: '2027-01-15T19:01:00.000Z', type: 'image' },
      { id: 'po', url: other, cloudUrl: other, uploaderUid: 'guest-2', uploaderName: 'אחר',
        hiddenFromProjection: false, uploadedAt: 3000, capturedAt: '2027-01-15T19:02:00.000Z', type: 'image' },
    ];
    mpCurrentUser = { uid: 'guest-1', isAnonymous: true };
    S.isGuest = true; S.guestName = 'אני';
    S.ev = { code: 'STREL3', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    window.eventPhotos = {}; // רענון: אין זיכרון מקומי
    localStorage.removeItem('st_photos_STREL3');
    window.__queries = [];
    renderGallery();
    await new Promise(res => setTimeout(res, 350));
    const displayIds = _lbDisplayPhotos.map(p => p.id);
    return { hasMine: displayIds.includes('pm'), hasOther: displayIds.includes('po'),
      whereUid: window.__queries.some(q => q.where && q.where[0] === 'uploaderUid' && q.where[2] === 'guest-1'),
      ordered: window.__queries.some(q => q.orderBy && q.orderBy[0] === 'uploadedAt' && q.orderBy[1] === 'desc') };
  });
  expect(r.hasMine).toBe(true);
  expect(r.hasOther).toBe(false);
  expect(r.whereUid).toBe(true);
  expect(r.ordered).toBe(true);
});

test('REL-04: תור — captureId ייחודי באותה מילישנייה, רישום לאירוע הנכון, backoff, וידאו', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'guest-1', isAnonymous: true };
    DB.currentUser = null;
    S.isGuest = true; S.guestName = 'אורח'; S.photos = 0; S.pending = 0;
    S.ev = { code: 'STREL4', name: 'אירוע', ownerId: 'sim-owner', pilot: true,
      storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'sim-preset', folder: 'ev' },
      date: new Date().toISOString().slice(0, 10), startTime: '00:00', endTime: '23:59' };
    window.eventPhotos = { STREL4: [] };
    uploadQueue = [];
    S.noSignal = true;
    const dataURL = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const meta = () => ({ eventCode: 'STREL4', capturedAt: '2027-01-15T19:00:00.000Z',
      uploaderName: 'אורח', scenarioId: 'main', scenarioName: 'האירוע המרכזי' });
    await uploadPhoto(dataURL, meta());
    await uploadPhoto(dataURL, meta()); // אותה מילישנייה בדיוק
    const queueIds = uploadQueue.map(i => i.captureId);
    const localUids = window.eventPhotos.STREL4.map(p => p.uploaderUid);
    // מעבר אירוע לפני העלאה — הרישום עדיין לאירוע המקורי
    S.ev = { code: 'STOTHER', name: 'אחר', ownerId: 'x', pilot: true };
    S.noSignal = false;
    window.uploadToCloudinary = async (d, code, name, item) => ({
      url: 'https://res.cloudinary.com/sim/image/upload/' + item.captureId + '.jpg',
      uploadedAt: new Date().toISOString() });
    await processUploadQueue();
    const docKeys = Object.keys(window.__store).filter(k => k.includes('events/STREL4/photos/'));
    const wrongKeys = Object.keys(window.__store).filter(k => k.includes('events/STOTHER/photos/'));
    // backoff עולה
    const d1 = scheduleQueueRetry({ retryCount: 1 });
    const d2 = scheduleQueueRetry({ retryCount: 3 });
    if (_queueRetryTimer) { clearTimeout(_queueRetryTimer); _queueRetryTimer = null; }
    // וידאו בתור
    S.ev = { code: 'STREL4', name: 'אירוע', ownerId: 'sim-owner', pilot: true,
      storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'sim-preset', folder: 'ev' } };
    window.uploadVideoToCloudinary = async () => ({
      url: 'https://res.cloudinary.com/sim/video/upload/v.mp4',
      uploadedAt: new Date().toISOString() });
    const vidCapture = makeCaptureId();
    uploadQueue = [{ type: 'video', blob: new Blob(['x'], { type: 'video/mp4' }),
      ext: 'mp4', ts: vidCapture, captureId: vidCapture, uploaderName: 'אורח',
      eventCode: 'STREL4', capturedAt: new Date().toISOString(),
      eventStartMs: Date.now() - 3600000, eventEndMs: Date.now() + 3600000,
      storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'sim-preset', folder: 'ev' } }];
    await processUploadQueue();
    const vidDoc = Object.values(window.__store).find(d => d && d.type === 'video');
    return { queueIds, localUids, queueAfter: uploadQueue.length,
      docKeys, wrongKeys, d1, d2,
      vidRegistered: !!vidDoc, vidCaptureOk: !!(vidDoc && vidDoc.captureId === vidCapture),
      maxVideoSecs: maxVideoSeconds(), maxVideoMB: MAX_VIDEO_UPLOAD_BYTES / 1048576 };
  });
  expect(r.queueIds[0]).toBeTruthy();
  expect(r.queueIds[0]).not.toBe(r.queueIds[1]);
  expect(r.localUids).toEqual(['guest-1', 'guest-1']);
  expect(r.queueAfter).toBe(0);
  expect(r.docKeys.length).toBe(2);
  expect(r.wrongKeys.length).toBe(0);
  expect(r.d2).toBeGreaterThan(r.d1);
  expect(r.vidRegistered).toBe(true);
  expect(r.vidCaptureOk).toBe(true);
  expect(r.maxVideoSecs).toBeLessThanOrEqual(60);
  expect(r.maxVideoMB).toBeLessThanOrEqual(50);
});

test('REL-04b: public_id דטרמיניסטי — already exists ו-preset דוחה', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const calls = [];
    const realFetch = window.fetch;
    let mode = 'exists';
    window.fetch = async (url, opts) => {
      const fd = opts.body;
      calls.push({ publicId: fd.get('public_id'), overwrite: fd.get('overwrite') });
      if (mode === 'exists') {
        return { ok: false, status: 400,
          json: async () => ({ error: { message: 'Resource already exists' } }) };
      }
      if (fd.get('public_id')) {
        return { ok: false, status: 400,
          json: async () => ({ error: { message: 'public_id is not allowed for unsigned uploads' } }) };
      }
      return { ok: true, status: 200,
        json: async () => ({ secure_url: 'https://res.cloudinary.com/sim/image/upload/fallback.jpg' }) };
    };
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    const url1 = await cloudinaryUpload({ blob, filename: 'photo.jpg', resourceType: 'image',
      eventCode: 'STREL4', storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'p', folder: 'ev' },
      folder: 'ev/guest', captureId: 'cap_test_123', ext: 'jpg' });
    mode = 'reject';
    const url2 = await cloudinaryUpload({ blob, filename: 'photo.jpg', resourceType: 'image',
      eventCode: 'STREL4', storage: { provider: 'cloudinary', cloudName: 'sim', uploadPreset: 'p', folder: 'ev' },
      folder: 'ev/guest', captureId: 'cap_test_456', ext: 'jpg' });
    window.fetch = realFetch;
    return { url1, url2, calls };
  });
  expect(r.url1).toContain('momenpix_STREL4_cap_test_123.jpg');
  expect(r.calls[0].overwrite).toBe('false');
  expect(r.url2).toContain('fallback.jpg');
  expect(r.calls[2].publicId).toBe(null); // ניסיון שני בלי public_id
});

test('REL-05: burst לא קורס ומייצר צילומים עם captureId', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'guest-1', isAnonymous: true };
    S.isGuest = true; S.photos = 0; S.camMode = 'photo';
    S.ev = { code: 'STREL5', name: 'אירוע', ownerId: 'sim-owner', pilot: true,
      date: new Date().toISOString().slice(0, 10), startTime: '00:00', endTime: '23:59' };
    // מצלמה מדומה: canvas עם videoWidth
    const old = document.getElementById('cam-vid');
    const c = document.createElement('canvas');
    c.id = 'cam-vid'; c.width = 64; c.height = 48;
    Object.defineProperty(c, 'videoWidth', { value: 64 });
    Object.defineProperty(c, 'videoHeight', { value: 48 });
    old.replaceWith(c);
    const captured = [];
    window.uploadPhoto = async (dataURL, meta) => { captured.push({ dataURL, meta }); };
    isBursting = true;
    takePhotoSilent();
    takePhotoSilent();
    isBursting = false;
    // בלי מצלמה — לא קורס
    c.remove();
    let threw = false;
    try { takePhotoSilent(); } catch (e) { threw = true; }
    return { count: captured.length,
      isData: captured.every(x => x.dataURL.startsWith('data:image')),
      methods: captured.map(x => x.meta.captureMethod),
      idsDistinct: captured[0].meta.captureId !== captured[1].meta.captureId,
      threw };
  });
  expect(r.count).toBe(2);
  expect(r.isData).toBe(true);
  expect(r.methods).toEqual(['burst', 'burst']);
  expect(r.idsDistinct).toBe(true);
  expect(r.threw).toBe(false);
});

test('REL-06: pagination — 200 החדשות קודם, עמוד שני משלים', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    window.__photosDocs = Array.from({ length: 250 }, (_, i) => ({
      id: 'p' + i, url: 'https://res.cloudinary.com/sim/image/upload/p' + i + '.jpg',
      cloudUrl: 'https://res.cloudinary.com/sim/image/upload/p' + i + '.jpg',
      uploaderUid: 'g1', uploaderName: 'א', hiddenFromProjection: false,
      uploadedAt: 1000000 + i, capturedAt: new Date(1000000 + i).toISOString(), type: 'image' }));
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    DB.currentUser = { name: 'Owner', role: 'owner' };
    S.isGuest = false;
    S.ev = { code: 'STREL6', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    const page1 = await fbGetPhotos('STREL6');
    const page2 = await fbGetPhotos('STREL6', { limit: 200, startAfterDoc: page1._lastDoc });
    window.eventPhotos = { STREL6: [] };
    renderGallery();
    await new Promise(res => setTimeout(res, 350));
    const btnVisible = document.getElementById('gal-more-btn').style.display !== 'none';
    await loadMoreGalleryPhotos();
    return { p1len: page1.length, p1first: page1[0].id, p1hasMore: page1._hasMore,
      p2len: page2.length, p2first: page2[0].id, p2hasMore: page2._hasMore,
      btnVisible, localCount: window.eventPhotos.STREL6.length,
      btnAfter: document.getElementById('gal-more-btn').style.display };
  });
  expect(r.p1len).toBe(200);
  expect(r.p1first).toBe('p249'); // החדשה ביותר, לא שרירותית
  expect(r.p1hasMore).toBe(true);
  expect(r.p2len).toBe(50);
  expect(r.p2first).toBe('p49');
  expect(r.p2hasMore).toBe(false);
  expect(r.btnVisible).toBe(true);
  expect(r.localCount).toBe(250);
  expect(r.btnAfter).toBe('none');
});

test('REL-07: Curator — חלון מקומי, כתיבה למסמך מדויק, בלי שליפת אוסף', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const base = Date.parse('2027-01-15T19:00:00.000Z');
    window.eventPhotos = { STREL7: [0, 30, 80, 200].map(sec => ({
      ts: new Date(base + sec * 1000).toISOString(),
      capturedAt: new Date(base + sec * 1000).toISOString() })) };
    window.__queries = [];
    curatorP0ComputeTemporal('STREL7', new Date(base).toISOString(), 80, 'doc-1');
    await new Promise(res => setTimeout(res, 150));
    const stored = window.__store['events/STREL7/photos/doc-1'];
    curatorP0Store('STREL7', new Date(base).toISOString(), 50, 0, null);
    await new Promise(res => setTimeout(res, 100));
    return { cluster: stored && stored.curator_p0 && stored.curator_p0.clusterCount,
      technical: stored && stored.curator_p0 && stored.curator_p0.technical,
      collectionQueries: window.__queries.filter(q => q.collection.includes('/photos')).length };
  });
  expect(r.cluster).toBe(2); // 30s ו-80s בחלון 90, בלי עצמו ובלי 200s
  expect(r.technical).toBe(80);
  expect(r.collectionQueries).toBe(0);
});

test('REL-08: מחיקה מדויקת לפי id, batch מעל 500, בלי הצלחה מזויפת', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    window.confirm = () => true;
    const sameUrl = 'https://res.cloudinary.com/sim/image/upload/same.jpg';
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    DB.currentUser = { name: 'Owner', role: 'owner' };
    S.isGuest = false;
    S.ev = { code: 'STREL8', name: 'אירוע', ownerId: 'sim-owner', pilot: true };
    const mk = (id, t) => ({ id, url: sameUrl, cloudUrl: sameUrl, uploaderUid: 'g1',
      uploaderName: 'א', hiddenFromProjection: false, ts: new Date(t).toISOString(),
      capturedAt: new Date(t).toISOString(), uploadedAt: t, type: 'image' });
    window.eventPhotos = { STREL8: [mk('a1', 1000), mk('a2', 2000), mk('a3', 3000)] };
    _renderGalleryPhotos(window.eventPhotos.STREL8); // ממוין יורד: a3,a2,a1
    await deleteGalleryPhoto(1); // a2 בלבד, למרות אותו URL
    const localLeft = window.eventPhotos.STREL8.map(p => p.id).sort();
    const deletedIds = window.__savedDocs.filter(d => d.deleted).map(d => d.id);
    // אורח לא מוחק
    mpCurrentUser = { uid: 'g1', isAnonymous: true };
    S.isGuest = true;
    await deleteGalleryPhoto(0);
    const deletedAfterGuest = window.__savedDocs.filter(d => d.deleted).length;
    // batch מעל 500 בעמודים
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    S.isGuest = false;
    window.__photosDocs = Array.from({ length: 450 }, (_, i) => ({
      id: 'd' + i, url: 'https://x/' + i + '.jpg', cloudUrl: 'https://x/' + i + '.jpg',
      uploaderUid: 'g1', uploadedAt: i, type: 'image' }));
    const n = await deleteAllPhotoDocs('STREL8');
    const batches = window.__savedDocs.filter(d => d.batchDeleted).map(d => d.batchDeleted);
    // doClear בלי הרשאת בעלים — לא מוחק ולא מציג הצלחה
    window.__photosDocs = [{ id: 'keep1', url: 'https://x/k.jpg', cloudUrl: 'https://x/k.jpg',
      uploaderUid: 'g1', uploadedAt: 1, type: 'image' }];
    mpCurrentUser = { uid: 'mgr-1', isAnonymous: false, email: 'm@sim.test' };
    S._managerActive = true; _managerVerifiedCode = 'STREL8';
    await doClear();
    const keptAfterManagerClear = window.__photosDocs.length;
    return { localLeft, deletedIds, deletedAfterGuest, n, batches,
      photosLeft: keptAfterManagerClear };
  });
  expect(r.localLeft).toEqual(['a1', 'a3']);
  expect(r.deletedIds).toEqual(['a2']);
  expect(r.deletedAfterGuest).toBe(1);
  expect(r.n).toBe(450);
  expect(r.batches).toEqual([400, 50]);
  expect(r.photosLeft).toBe(1);
});
