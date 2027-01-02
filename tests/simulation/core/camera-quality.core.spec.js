/**
 * MomenPix — Camera Quality Simulation (CORE)
 * בודק איכות אמיתית, לא רק "לא קרס": מקור חיישן כמו שהוא, תוויות אמת,
 * פלאש, זום, חשיפה/ריצוד, חושך, וידאו וכל לחיץ מצלמה.
 * Firebase/Cloudinary מוחלפים במוקים; שום שירות אמיתי לא נגע.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page) {
  await stubRoutes(page);
  await page.goto('./', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => typeof window.takePhotoNow === 'function', null, { timeout: 10000 });
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test' };
    S.isGuest = false;
    const _d = new Date(); const _iso = _d.getFullYear() + '-' + String(_d.getMonth()+1).padStart(2,'0') + '-' + String(_d.getDate()).padStart(2,'0');
    S.ev = { code: 'STSIM1', name: 'אירוע סימולציה', date: _iso, startTime: '00:00', endTime: '23:59',
      ownerId: 'sim-owner', pilot: true, free: true, freePlan: true,
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'owner-preset', folder: 'sim' } };
    DB.currentUser = { name: 'Sim', email: 'owner@sim.test', uid: 'sim-owner', role: 'owner' };
    S.photos = 0;
    window.__uploads = [];
    window.uploadPhoto = function (dataURL, meta) { window.__uploads.push({ dataURL, meta }); };
  });
}
// משתני let גלובליים אינם על window — מזריקים דרך script כמו בבדיקות הקיימות
async function setGlobals(page, code) {
  await page.evaluate((c) => {
    const sc = document.createElement('script');
    sc.textContent = c;
    document.head.appendChild(sc); sc.remove();
  }, code);
}

test('CQ-01: תוויות אמת — מקסימום כברירת מחדל, בלי MP', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => ({
    options: S.mbOptions, idx: S.mbIdx,
    chip: document.getElementById('mb-val').textContent,
    jpeg: getJpegQuality(), maxSide: photoQuality().maxSide,
  }));
  expect(r.options).toEqual(['חסכוני', 'מאוזן', 'מקסימום']);
  expect(r.idx).toBe(2);
  expect(r.chip).toBe('מקסימום');
  expect(r.maxSide).toBe(0);
  expect(r.jpeg).toBe(0.97);
});

test('CQ-02: מקסימום — קובץ החיישן עולה כמו שהוא, עם פלאש אמיתי', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 3200; canvas.height = 2400;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 3200, 2400);
    g.addColorStop(0, '#123456'); g.addColorStop(1, '#fedcba');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 3200, 2400);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.95));
    window.__fakeBlob = blob;
    window.__icSettings = null;
    const sc = document.createElement('script');
    sc.textContent = `_photoCaps={imageWidth:{max:4000},imageHeight:{max:3000},fillLightMode:['flash','off']};
      _imageCaptureInstance={takePhoto:function(st){window.__icSettings=st;return Promise.resolve(window.__fakeBlob);}};`;
    document.head.appendChild(sc); sc.remove();
    await toggleFlash();
    await takePhotoNow();
    const up = window.__uploads[window.__uploads.length - 1];
    const bin = atob(up.dataURL.split(',')[1]);
    return {
      settings: window.__icSettings,
      blobSize: blob.size, uploadedBytes: bin.length,
      sameHead: bin.charCodeAt(0) === 0xff && bin.charCodeAt(1) === 0xd8,
      metaW: up.meta.captureWidth, metaH: up.meta.captureHeight, metaBytes: up.meta.captureBytes,
    };
  });
  expect(r.settings.fillLightMode).toBe('flash');
  expect(r.settings.imageWidth).toBe(4000);
  expect(r.settings.imageHeight).toBe(3000);
  expect(r.uploadedBytes).toBe(r.blobSize); // אותם בייטים — בלי הקטנה/דחיסה חוזרת
  expect(r.sameHead).toBe(true);
  expect(r.metaW).toBe(3200); expect(r.metaH).toBe(2400); expect(r.metaBytes).toBe(r.blobSize);
});

test('CQ-03: מאוזן מקטין ל-2560 רק בבחירת האורח', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    S.mbIdx = 1;
    const canvas = document.createElement('canvas');
    canvas.width = 3200; canvas.height = 2400;
    canvas.getContext('2d').fillRect(0, 0, 3200, 2400);
    window.__fakeBlob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.95));
    const sc = document.createElement('script');
    sc.textContent = `_photoCaps={imageWidth:{max:4000},imageHeight:{max:3000},fillLightMode:['off']};
      _imageCaptureInstance={takePhoto:function(){return Promise.resolve(window.__fakeBlob);}};flashOn=false;`;
    document.head.appendChild(sc); sc.remove();
    await takePhotoNow();
    const up = window.__uploads[window.__uploads.length - 1];
    return { w: up.meta.captureWidth, h: up.meta.captureHeight };
  });
  expect(Math.max(r.w, r.h)).toBeLessThanOrEqual(2560);
});

test('CQ-04: פנס מתוזמן סביב הצילום כשאין פלאש חיישן', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    window.__order = [];
    const canvas = document.createElement('canvas');
    canvas.width = 800; canvas.height = 600;
    canvas.getContext('2d').fillRect(0, 0, 800, 600);
    window.__fakeBlob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9));
    window.__fakeTorch = { applyConstraints: function (c) {
      window.__order.push('torch:' + c.advanced[0].torch); return Promise.resolve(); } };
    const sc = document.createElement('script');
    sc.textContent = `_photoCaps={fillLightMode:['off']};torchTrack=window.__fakeTorch;
      _imageCaptureInstance={takePhoto:function(){window.__order.push('capture');return Promise.resolve(window.__fakeBlob);}};`;
    document.head.appendChild(sc); sc.remove();
    await toggleFlash();
    await takePhotoNow();
    return window.__order;
  });
  expect(r).toEqual(['torch:true', 'capture', 'torch:false']);
});

test('CQ-05: זום רק בתמיכה אמיתית, מחוון מהמכשיר', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const out = {};
    out.unsupported = await applyZoom(3);
    out.zoomAfterUnsupported = S.currentZoom;
    const track = {
      _zoom: 1,
      applyConstraints: function (c) { this._zoom = c.advanced[0].zoom; return Promise.resolve(); },
      getSettings: function () { return { zoom: this._zoom }; },
      getCapabilities: function () { return { zoom: { min: 1, max: 4, step: 0.1 } }; },
    };
    S.camStream = { getVideoTracks: () => [track], getAudioTracks: () => [] };
    const sc = document.createElement('script');
    sc.textContent = '_zoomCaps={min:1,max:4,step:0.1};';
    document.head.appendChild(sc); sc.remove();
    out.clamped = await applyZoom(99);
    out.label = document.getElementById('zoom-val').textContent;
    out.rangeMax = document.getElementById('zoom-range').max;
    return out;
  });
  expect(r.unsupported).toBeNull();
  expect(r.zoomAfterUnsupported).toBe(1);
  expect(r.clamped).toBe(4);
  expect(r.label).toBe('4.0×');
  expect(r.rangeMax).toBe('4');
});

test('CQ-06: חשיפה רציפה + 50Hz, בלי נעילה ידנית; חושך מהמכשיר', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const calls = [];
    const track = {
      applyConstraints: function (c) {
        calls.push(c.advanced[0]);
        // משולב נכשל — כל אחד בנפרד מצליח
        if (Object.keys(c.advanced[0]).length > 1) return Promise.reject(new Error('combined'));
        return Promise.resolve();
      },
      getCapabilities: function () { return { exposureCompensation: { min: -2, max: 2 } }; },
      getSettings: function () { return {}; },
    };
    await applyCameraFallbacks(track);
    S.camStream = { getVideoTracks: () => [track], getAudioTracks: () => [] };
    const sc = document.createElement('script');
    sc.textContent = '_trackCaps={exposureCompensation:{min:-2,max:2}};';
    document.head.appendChild(sc); sc.remove();
    await toggleNightMode();
    const nightOn = S.nightMode;
    await toggleNightMode();
    return { calls, nightOn, nightOff: S.nightMode };
  });
  const flat = JSON.stringify(r.calls);
  expect(flat).toContain('powerLineFrequency');
  expect(flat).toContain('"exposureMode":"continuous"');
  expect(flat).not.toContain('"exposureMode":"manual"');
  expect(flat).toContain('"exposureCompensation":1.5');
  expect(r.nightOn).toBe(true);
  expect(r.nightOff).toBe(false);
});

test('CQ-07: וידאו — קצב, משך ותווית לפי בפועל', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const out = {
      b720: videoBitrateFor(1280, 720), b1080: videoBitrateFor(1920, 1080), b4k: videoBitrateFor(3840, 2160),
    };
    const track = {
      applyConstraints: function () { return Promise.resolve(); },
      getSettings: function () { return { width: 1920, height: 1080, frameRate: 30 }; },
    };
    S.camStream = { getVideoTracks: () => [track], getAudioTracks: () => [{}] };
    S.vidResIdx = 2; // ביקש 4K, המכשיר נותן 1080p
    const actual = await applyVideoResolution();
    out.actual = actual;
    out.chip = document.getElementById('vid-res-val').textContent;
    out.badge = document.getElementById('cam-recmax').textContent;
    out.maxSecs = maxVideoSeconds();
    return out;
  });
  expect(r.b720).toBe(6000000);
  expect(r.b1080).toBe(10000000);
  expect(r.b4k).toBe(20000000);
  expect(r.actual.label).toBe('1080p');
  expect(r.chip).toBe('1080p');
  expect(r.maxSecs).toBe(r.actual.seconds);
  expect(r.badge).toContain(':');
  expect(r.actual.seconds * (r.actual.bitrate + 128000) / 8).toBeLessThan(50 * 1024 * 1024);
});

test('CQ-08: לחיצים — פנורמה נדחית, מעבר מצב עוצר הקלטה, שחרור רצף לא מצלם', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async () => {
    const out = {};
    S.camMode = 'photo';
    setCamMode('panorama');
    out.afterPanorama = S.camMode;
    let stopped = false;
    S.mediaRecorder = { state: 'recording', stop: function () { stopped = true; this.state = 'inactive'; } };
    S.recTimer = setInterval(() => {}, 1000);
    S.camMode = 'video';
    setCamMode('photo');
    out.recStopped = stopped;
    out.recTimerCleared = S.recTimer === null;
    const before = window.__uploads.length;
    const sc = document.createElement('script');
    sc.textContent = 'isBursting=true;';
    document.head.appendChild(sc); sc.remove();
    stopBurst();
    camAct(); // הקליק של שחרור האצבע
    await new Promise(res => setTimeout(res, 300));
    out.uploadsAfterBurstRelease = window.__uploads.length - before;
    return out;
  });
  expect(r.afterPanorama).toBe('photo');
  expect(r.recStopped).toBe(true);
  expect(r.recTimerCleared).toBe(true);
  expect(r.uploadsAfterBurstRelease).toBe(0);
});
