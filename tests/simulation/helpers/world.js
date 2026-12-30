/**
 * Momenpix Simulation World — סביבת בדיקה קבועה אחת לכל התפקידים.
 *
 * עולם אחד משותף: אירוע ניסיון פעיל + אירוע שהסתיים, בעל אירוע,
 * מנהל שאינו בעלים, אורחים מדומים ומסך הקרנה. כל שחקן רץ בהקשר
 * דפדפן נפרד (מכשיר נפרד), וה"שרת" המדומה עובר בין המכשירים
 * בצילום מצב, כמו ש-Firestore אמיתי משתף נתונים בין טלפונים.
 * שום שירות אמיתי לא נגע: Firebase, Cloudinary ו-CDN מוחלפים.
 */
const { stubRoutes } = require('../../mocks/app-stubs');
const crypto = require('crypto');
function phoneKey(code, phone) {
  return 'ph_' + crypto.createHash('sha256').update(code + ':' + phone.replace(/\D/g, '')).digest('hex');
}
// מספרים מאושרים כברירת מחדל בעולם; 050-9999999 בכוונה לא ברשימה.
const APPROVED_PHONES = ['0501111111', '0502222222', '0503333333', '0504444444', '0505555555'];

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function isoDaysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeEvent(overrides = {}) {
  return Object.assign({
    code: 'EVWORLD1', name: 'אירוע סימולציה', type: 'חתונה',
    date: isoDaysFromNow(0), startTime: '00:00', endTime: '23:59',
    ownerId: 'sim-owner', owner1Name: 'בעל אירוע', owner1Phone: '050-0000000',
    pilot: true, paid: true, freePlan: true, usedGB: 0, scenarios: [],
    storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'owner-preset', folder: 'sim-event' },
  }, overrides);
}

function makePhoto(overrides = {}) {
  return Object.assign({
    id: 'photo-' + Math.random().toString(36).slice(2, 9),
    url: PIXEL, cloudUrl: PIXEL, type: 'image',
    ts: new Date().toISOString(), capturedAt: new Date().toISOString(),
    uploadedAt: Date.now(), uploaderName: 'אורח', uploaderUid: 'sim-anon',
    scenarioId: 'main',
    curator_p0: { technical: 90, sharpness: 90, exposure: 80 },
  }, overrides);
}

/** פותח שחקן במכשיר נפרד, עם כל השירותים מוחלפים במדומים. */
async function openActor(browser, opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 412, height: 915 },
    isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String((e && e.message) || e)));
  await stubRoutes(page);
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com/,
    r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://api.cloudinary.com/**', r => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ secure_url: 'https://res.cloudinary.com/owner-cloud/image/upload/sim/photo.jpg', public_id: 'sim/photo' }),
  }));
  await page.route('https://res.cloudinary.com/**', r => r.fulfill({
    status: 200, contentType: 'image/gif',
    body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
  }));
  await page.addInitScript(() => {
    window.__opened = []; window.__copied = [];
    window.open = function (url) { window.__opened.push(String(url)); return null; };
    if (!navigator.clipboard) Object.defineProperty(navigator, 'clipboard', { value: {} });
    navigator.clipboard.writeText = function (t) { window.__copied.push(String(t)); return Promise.resolve(); };
    window.confirm = function () { return true; };
    window.alert = function () {};
  });
  await page.goto(opts.path || './', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => typeof window.nav === 'function', null, { timeout: 10000 });
  return { context, page, errors };
}

/** זורע את העולם המשותף במכשיר: אירוע פעיל, אירוע שהסתיים, מנהל. */
async function seedWorld(page, opts = {}) {
  const active = makeEvent(opts.active || {});
  const ended = makeEvent(Object.assign({ code: 'EVENDED1', name: 'אירוע שהסתיים', date: isoDaysFromNow(-2) }, opts.ended || {}));
  const approved = APPROVED_PHONES.map(ph => ({ key: phoneKey(active.code, ph), last4: ph.slice(-4) }));
  await page.evaluate(({ active, ended, approved }) => {
    window.__eventDoc = JSON.parse(JSON.stringify(active));
    window.__store = window.__store || {};
    window.__store['events/' + active.code] = JSON.parse(JSON.stringify(active));
    window.__store['events/' + ended.code] = JSON.parse(JSON.stringify(ended));
    window.__store['events/' + active.code + '/managers/sim-manager'] =
      { uid: 'sim-manager', active: true, email: 'manager@sim.test', name: 'מנהל אירוע' };
    approved.forEach(a => {
      window.__store['events/' + active.code + '/approvedGuests/' + a.key] =
        { eventCode: active.code, label: 'מוזמן סימולציה', phoneLast4: a.last4,
          addedBy: 'sim-owner', addedByRole: 'owner', createdAtMs: Date.now() };
    });
    window.__photosDocs = window.__photosDocs || [];
  }, { active, ended, approved });
  return { active, ended };
}

/** צילום מצב של השרת המדומה, להעברה למכשיר הבא. */
async function snapshotServer(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify({
    store: window.__store || {}, photos: window.__photosDocs || [],
    eventDoc: window.__eventDoc || null,
  })));
}

async function restoreServer(page, snap) {
  await page.evaluate((s) => {
    window.__store = JSON.parse(JSON.stringify(s.store || {}));
    window.__photosDocs = JSON.parse(JSON.stringify(s.photos || []));
    if (s.eventDoc) window.__eventDoc = JSON.parse(JSON.stringify(s.eventDoc));
  }, snap);
}

/** נכנס כשחקן מחובר עם תפקיד נתון לתוך האירוע. */
async function enterAs(page, role, event) {
  await page.evaluate(({ role, event }) => {
    const users = {
      owner: { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'בעל אירוע' },
      manager: { uid: 'sim-manager', isAnonymous: false, email: 'manager@sim.test', displayName: 'מנהל אירוע' },
      guest: { uid: 'sim-anon', isAnonymous: true },
    };
    mpCurrentUser = users[role];
    S.isGuest = role === 'guest';
    S.ev = JSON.parse(JSON.stringify(event));
    DB.currentUser = { name: users[role].displayName || 'אורח', email: users[role].email || '', uid: users[role].uid, role };
    if (role === 'manager') {
      S._managerActive = true;
      window._managerVerifiedCode = event.code;
      try { _managerVerifiedCode = event.code; } catch (e) {}
    }
    if (!DB.events.find(e => e.code === event.code)) DB.events.push(JSON.parse(JSON.stringify(event)));
    window.eventPhotos = window.eventPhotos || {};
    window.eventPhotos[event.code] = (window.__photosDocs || []).map(p => ({ ...p }));
  }, { role, event });
}

module.exports = { PIXEL, phoneKey, APPROVED_PHONES, isoDaysFromNow, makeEvent, makePhoto, openActor, seedWorld, snapshotServer, restoreServer, enterAs };
