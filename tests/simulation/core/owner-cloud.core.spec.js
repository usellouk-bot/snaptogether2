/**
 * MomenPix — Owner Cloud (Cloudinary) Simulation Tests — CORE
 * tests/simulation/core/owner-cloud.core.spec.js
 *
 * בודק את יכולת "ענן בעל האירוע" בלי Cloudinary/Firebase אמיתיים:
 * Firebase מוחלף בסטאב שלוכד את מסמכי האירוע שנשמרים, וכל קריאות
 * Cloudinary נתפסות ב-page.route ונרשמות לבדיקה.
 *
 * OC-01: כרטיס הענן וההדרכה הקצרה מופיעים ביצירת אירוע
 * OC-02: בדיקת חיבור עם פרטים שגויים → שגיאה בעברית, האירוע לא נוצר
 * OC-03: בדיקת חיבור תקינה → האירוע נוצר ו-storage נשמר במסמך
 * OC-04: העלאת תמונת אורח הולכת לענן בעל האירוע, לא לברירת המחדל
 * OC-05: אירוע בלי storage לא מעלה לשום ענן (אין נפילה לענן Momenpix)
 * OC-07: וידאו/ענן חלקי בלי פרטים מלאים נחסמים; אזהרת preset ייעודי מוצגת
 *
 * רץ מול baseURL מהקונפיג (מקומי או פרוס), לא כתובת קשיחה.
 */

const { test, expect } = require('@playwright/test');

// ── Firebase stub ────────────────────────────────────────────────────────────
// מחליף את סקריפטי ה-CDN של Firebase. כל שמירת מסמך נרשמת ב-window.__savedDocs.
const FIREBASE_STUB = `
window.__savedDocs = [];
(function(){
  function makeDoc(collection, id){
    return {
      id: id,
      set: function(data){
        window.__savedDocs.push({ collection: collection, id: id,
          data: JSON.parse(JSON.stringify(data || {})) });
        return Promise.resolve();
      },
      update: function(data){
        window.__savedDocs.push({ collection: collection, id: id, update: true,
          data: JSON.parse(JSON.stringify(data || {})) });
        return Promise.resolve();
      },
      get: function(){ return Promise.resolve({ exists: false, data: function(){ return null; } }); },
      delete: function(){ return Promise.resolve(); },
      collection: function(sub){ return makeCollection(collection + '/' + id + '/' + sub); },
      onSnapshot: function(cb){ return function(){}; }
    };
  }
  function makeCollection(name){
    var q = {
      doc: function(id){ return makeDoc(name, id || 'auto-id'); },
      add: function(data){
        window.__savedDocs.push({ collection: name, id: 'auto-id',
          data: JSON.parse(JSON.stringify(data || {})) });
        return Promise.resolve({ id: 'auto-id' });
      },
      where: function(){ return q; },
      orderBy: function(){ return q; },
      limit: function(){ return q; },
      get: function(){ return Promise.resolve({ docs: [], empty: true, forEach: function(){} }); },
      onSnapshot: function(cb){ return function(){}; }
    };
    return q;
  }
  var authStub = {
    currentUser: null,
    onAuthStateChanged: function(cb){ window.__authCb = cb; setTimeout(function(){ cb(null); }, 0); },
    signInAnonymously: function(){
      var u = { uid: 'sim-anon', isAnonymous: true };
      authStub.currentUser = u; return Promise.resolve({ user: u });
    },
    signInWithEmailAndPassword: function(){
      var u = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'Sim Owner' };
      authStub.currentUser = u; return Promise.resolve({ user: u });
    },
    createUserWithEmailAndPassword: function(){
      var u = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'Sim Owner' };
      authStub.currentUser = u; return Promise.resolve({ user: u });
    },
    signOut: function(){ authStub.currentUser = null; return Promise.resolve(); }
  };
  window.firebase = {
    initializeApp: function(){ return {}; },
    firestore: function(){ return { collection: makeCollection }; },
    auth: function(){ return authStub; }
  };
  window.firebase.auth.EmailAuthProvider = { credential: function(){ return {}; } };
  window.firebase.firestore.FieldValue = {
    serverTimestamp: function(){ return Date.now(); },
    increment: function(n){ return n; },
    arrayUnion: function(x){ return x; },
    delete: function(){ return null; }
  };
})();
`;

// סטאבים לספריות CDN אחרות כדי שהבדיקה לא תלויה ברשת חיצונית.
const LIB_STUBS = `
window.QRCode = function(el){ if(el) el.textContent = 'QR'; };
window.QRCode.CorrectLevel = { H: 2, M: 0, L: 1, Q: 3 };
window.jsQR = function(){ return null; };
window.JSZip = function(){};
window.saveAs = function(){};
`;

/**
 * מכין דף עם מוקים ופותח את האפליקציה.
 * cloudinaryHandler(route, url) מחליט מה Cloudinary "מחזיר".
 * מחזיר מערך של כל קריאות ה-Cloudinary שנתפסו: {url, postData}
 */
async function openApp(page, cloudinaryHandler) {
  const cloudinaryCalls = [];

  await page.route('**/firebase-*-compat.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: FIREBASE_STUB }));
  await page.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net\/npm\/jsqr/, route => {
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: LIB_STUBS });
  });
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, route =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://api.cloudinary.com/**', async route => {
    const req = route.request();
    let postData = '';
    try { const b = req.postDataBuffer(); postData = b ? b.toString('latin1') : (req.postData() || ''); } catch (e) { /* multipart binary */ }
    cloudinaryCalls.push({ url: req.url(), method: req.method(), postData });
    await cloudinaryHandler(route, req.url());
  });

  await page.addInitScript(() => {
    window.__formEntries = [];
    const origFetch = window.fetch;
    window.fetch = function (url, opts) {
      try {
        if (opts && opts.body && typeof opts.body.entries === 'function') {
          const entries = {};
          for (const [k, v] of opts.body.entries()) entries[k] = typeof v === 'string' ? v : '[file]';
          window.__formEntries.push({ url: String(url), entries });
        }
      } catch (e) {}
      return origFetch.apply(this, arguments);
    };
  });
  await page.goto('./', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('#s-create', { state: 'attached', timeout: 10000 });
  // ודא שהסקריפט הראשי רץ (הפונקציות הגלובליות קיימות)
  await page.waitForFunction(() => typeof window.submitCreate === 'function'
    && typeof window.uploadToCloudinary === 'function', null, { timeout: 10000 });
  return cloudinaryCalls;
}

function cloudinaryOK(route) {
  const cloud = new URL(route.request().url()).pathname.split('/')[2] || 'unknown';
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      secure_url: `https://res.cloudinary.com/${cloud}/image/upload/sim/photo.jpg`,
      public_id: 'sim/photo',
      format: 'jpg',
    }),
  });
}

// מדמה בעל אירוע מחובר (לא אנונימי) ופותח את מסך יצירת האירוע.
async function loginAsOwnerAndOpenCreate(page) {
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'Sim Owner' };
    startNew();
  });
  await expect(page.locator('#s-create')).toHaveClass(/active/);
}

async function fillEventForm(page) {
  await page.fill('#c-name', 'אירוע סימולציה');
  await page.fill('#c-date', '2027-01-15');
  await page.fill('#c-start', '19:00');
  await page.fill('#c-end', '23:00');
  await page.fill('#c-o1n', 'בעל אירוע');
  await page.fill('#c-o1p', '050-0000000');
}

// ── OC-01 ────────────────────────────────────────────────────────────────────

test('OC-01: כרטיס הענן וההדרכה הקצרה מופיעים ביצירת אירוע', async ({ page }) => {
  await openApp(page, cloudinaryOK);
  await loginAsOwnerAndOpenCreate(page);

  const create = page.locator('#s-create');
  await expect(create.getByText('☁️ הענן שלך')).toBeVisible();
  await expect(create.getByText('התמונות של האורחים יישמרו בענן שלך, בחינם. שלושה צעדים:')).toBeVisible();
  await expect(create.getByText(/פתח חשבון חינמי ב־Cloudinary/)).toBeVisible();
  await expect(create.getByText(/מהמסך הראשי/)).toBeVisible();
  await expect(create.getByText(/צור הרשאת העלאה/)).toBeVisible();
  await expect(page.locator('#c-cloud-name')).toBeVisible();
  await expect(page.locator('#c-upload-preset')).toBeVisible();
  await expect(page.locator('#c-cloud-folder')).toBeVisible();
  await expect(page.locator('#c-cloud-test-btn')).toBeVisible();
  await expect(create.getByText('אלה לא סיסמאות. לעולם אל תזין כאן סיסמה.')).toBeVisible();
});

// ── OC-02 ────────────────────────────────────────────────────────────────────

test('OC-02: פרטי ענן שגויים → שגיאה בעברית והאירוע לא נוצר', async ({ page }) => {
  // Cloudinary "לא מוצא" את הענן
  const calls = await openApp(page, route => route.fulfill({
    status: 404,
    contentType: 'application/json',
    body: JSON.stringify({ error: { message: 'Unknown cloud' } }),
  }));
  await loginAsOwnerAndOpenCreate(page);
  await fillEventForm(page);
  await page.fill('#c-cloud-name', 'no-such-cloud');
  await page.fill('#c-upload-preset', 'momenpix');
  await page.fill('#c-cloud-folder', 'momenpix-event');

  await page.click('#c-cloud-test-btn');
  await expect(page.locator('#c-cloud-status')).toContainText('לא נמצא ענן בשם הזה');

  // ניסיון ליצור אירוע עם אותם פרטים שגויים — חייב להיחסם
  await page.evaluate(() => window.submitCreate());
  await page.waitForTimeout(500);

  const saved = await page.evaluate(() => window.__savedDocs.filter(d => d.collection === 'events'));
  expect(saved.length, 'אסור לשמור אירוע ב-Firestore כשבדיקת הענן נכשלה').toBe(0);
  await expect(page.locator('#s-create')).toHaveClass(/active/);
  expect(calls.length).toBeGreaterThanOrEqual(1);
  expect(calls[0].url).toContain('/v1_1/no-such-cloud/image/upload');
});

// ── OC-03 ────────────────────────────────────────────────────────────────────

test('OC-03: בדיקת חיבור תקינה → האירוע נוצר ו-storage נשמר במסמך', async ({ page }) => {
  const calls = await openApp(page, cloudinaryOK);
  await loginAsOwnerAndOpenCreate(page);
  await fillEventForm(page);
  await page.fill('#c-cloud-name', 'owner-cloud');
  await page.fill('#c-upload-preset', 'owner-preset');
  await page.fill('#c-cloud-folder', 'my-event-folder');

  await page.click('#c-cloud-test-btn');
  await expect(page.locator('#c-cloud-status')).toContainText('החיבור לענן שלך עובד');

  await page.evaluate(() => window.submitCreate());
  await page.waitForFunction(
    () => window.__savedDocs.some(d => d.collection === 'events' && d.data && d.data.storage),
    null, { timeout: 10000 });

  const saved = await page.evaluate(() =>
    window.__savedDocs.filter(d => d.collection === 'events' && d.data && d.data.storage));
  expect(saved.length).toBeGreaterThanOrEqual(1);
  expect(saved[saved.length - 1].data.storage).toEqual({
    provider: 'cloudinary',
    cloudName: 'owner-cloud',
    uploadPreset: 'owner-preset',
    folder: 'my-event-folder',
  });

  // בדיקת החיבור הלכה לענן בעל האירוע עם ה-preset שלו
  expect(calls.length).toBeGreaterThanOrEqual(1);
  expect(calls[0].url).toContain('/v1_1/owner-cloud/image/upload');
  const fe = await page.evaluate(() => window.__formEntries);
  expect(fe[0].entries.upload_preset).toBe('owner-preset');
});

// ── OC-04 / OC-05 ────────────────────────────────────────────────────────────

const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==';

test('OC-04: העלאת תמונת אורח הולכת לענן בעל האירוע ולא לברירת המחדל', async ({ page }) => {
  const calls = await openApp(page, cloudinaryOK);

  const result = await page.evaluate(async (dataURL) => {
    S.ev = {
      code: 'SIMOC4', name: 'אירוע סימולציה', date: '2027-01-15',
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'owner-preset', folder: 'my-event-folder' },
    };
    return window.uploadToCloudinary(dataURL, 'SIMOC4', 'אורח', {});
  }, TINY_JPEG_DATA_URL);

  expect(result && result.url).toContain('res.cloudinary.com/owner-cloud/');
  expect(calls.length).toBe(1);
  expect(calls[0].url).toContain('/v1_1/owner-cloud/image/upload');
  expect(calls[0].url).not.toContain('dufzgvkzi');
  const fe = await page.evaluate(() => window.__formEntries);
  expect(fe[0].entries.upload_preset).toBe('owner-preset');
  expect(fe[0].entries.folder).toContain('my-event-folder');
});

test('OC-05: אירוע בלי storage לא מעלה לשום ענן — אין נפילה לענן Momenpix', async ({ page }) => {
  const calls = await openApp(page, cloudinaryOK);

  const result = await page.evaluate(async (dataURL) => {
    S.ev = { code: 'SIMOC5', name: 'אירוע ישן', date: '2027-01-15' }; // בלי storage
    return window.uploadToCloudinary(dataURL, 'SIMOC5', 'אורח', {});
  }, TINY_JPEG_DATA_URL);

  expect(result, 'בלי ענן בעלים ההעלאה חייבת להיחסם').toBeNull();
  expect(calls.length, 'אסור לפנות ל-Cloudinary בכלל בלי ענן בעלים').toBe(0);
});

test('OC-07: וידאו וענן חלקי נחסמים בלי פרטי בעלים מלאים; אזהרת preset מוצגת', async ({ page }) => {
  const calls = await openApp(page, cloudinaryOK);

  const result = await page.evaluate(async () => {
    S.ev = { code: 'SIMOC7', name: 'אירוע', date: '2027-01-15' }; // בלי storage
    const video = await window.uploadVideoToCloudinary(
      new Blob(['x'.repeat(1000)], { type: 'video/mp4' }), 'SIMOC7', 'mp4', null, { uploaderName: 'אורח' });
    // ענן חלקי: שם ענן בלי הרשאה — לא תקין להעלאה
    S.ev = { code: 'SIMOC7', storage: { provider: 'cloudinary', cloudName: 'owner-cloud' } };
    const partial = await window.uploadToCloudinary(
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==',
      'SIMOC7', 'אורח', {});
    return { video, partial };
  });

  expect(result.video).toBeNull();
  expect(result.partial).toBeNull();
  expect(calls.length, 'אף העלאה לא יצאה החוצה').toBe(0);

  // אזהרת preset ייעודי + מחיקה אחרי האירוע מופיעה ביצירה ובעריכה
  const warnings = await page.evaluate(() =>
    [...document.querySelectorAll('div')].filter(d =>
      d.textContent.includes('הרשאה ייעודית רק לאירוע הזה')
      && d.textContent.includes('מחק אותה מיד אחרי האירוע')).length);
  expect(warnings).toBeGreaterThanOrEqual(2);
});

// ── OC-06: פיילוט ללא מגבלת תמונות ─────────────────────────────────────────

test('OC-06: פיילוט בענן בעל האירוע — אין מגבלה, מעבר ל-100 העלאות ומונה ∞', async ({ page }) => {
  const calls = await openApp(page, cloudinaryOK);

  const result = await page.evaluate(async (dataURL) => {
    S.ev = {
      code: 'SIMOC6', name: 'פיילוט', date: '2027-01-15', free: true, freePlan: true,
      storageGB: 5,
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'owner-preset', folder: 'pilot' },
    };
    const limit = getPhotoLimit();
    // 120 העלאות בפועל — הרבה מעבר למגבלה הישנה של 50 ול-60 שנעצרו בפיילוט
    let ok = 0;
    for (let i = 0; i < 120; i++) {
      const r = await window.uploadToCloudinary(dataURL, 'SIMOC6', 'אורח', {});
      if (r && r.url) ok++;
    }
    // מונה מצלמה ב-1000 תמונות: ∞, ואין חסימת אחסון על כפתור הצילום
    S.photos = 1000; S.pending = 0;
    updCamUI();
    const limText = document.getElementById('cam-limit').textContent;
    const shutter = document.getElementById('shutterEl');
    const shutterBlocked = shutter && shutter.style.pointerEvents === 'none';
    // אירוע חינמי ישן בלי ענן בעל אירוע — מגבלת 50 נשמרת בהמתנה
    S.ev = { code: 'SIMOLD', free: true };
    const oldLimit = getPhotoLimit();
    return { limitIsInfinity: limit === Infinity, ok, limText, shutterBlocked, oldLimit };
  }, TINY_JPEG_DATA_URL);

  expect(result.limitIsInfinity, 'מגבלת הפיילוט חייבת להיות אינסופית').toBe(true);
  expect(result.ok).toBe(120);
  expect(calls.length).toBe(120);
  expect(calls.every(c => c.url.includes('/v1_1/owner-cloud/image/upload'))).toBe(true);
  expect(result.limText).toBe('∞');
  expect(result.shutterBlocked).toBe(false);
  expect(result.oldLimit).toBe(50);
});
