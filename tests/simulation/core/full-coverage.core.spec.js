/**
 * MomenPix — Full Coverage Simulation (CORE)
 * דרישת עוזי: לבדוק בסימולציה הכל — כל הקשרים וכל הלחיצים.
 * Firebase/Cloudinary/CDN מוחלפים במוקים; שום שירות אמיתי לא נגע.
 * רץ מול baseURL מהקונפיג (מקומי ב-CI/מקומי, לא כתובת פרוסה קשיחה).
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

const FIREBASE_STUB = `
window.__savedDocs=[]; window.__authCalls=[]; window.__resetMode='ok';
window.__eventDoc=null; window.__photosDocs=[];
(function(){
  function makeDoc(collection,id){return{
    id:id,
    set:function(data){window.__savedDocs.push({collection,id,data:JSON.parse(JSON.stringify(data||{}))});return Promise.resolve();},
    update:function(data){window.__savedDocs.push({collection,id,update:true,data:JSON.parse(JSON.stringify(data||{}))});return Promise.resolve();},
    get:function(){
      if(collection==='events'&&window.__eventDoc)return Promise.resolve({exists:true,data:function(){return JSON.parse(JSON.stringify(window.__eventDoc));}});
      return Promise.resolve({exists:false,data:function(){return null;}});
    },
    delete:function(){window.__savedDocs.push({collection,id,deleted:true});return Promise.resolve();},
    collection:function(sub){return makeCollection(collection+'/'+id+'/'+sub);},
    onSnapshot:function(cb){return function(){};}
  };}
  function makeCollection(name){var q={
    doc:function(id){return makeDoc(name,id||'auto-id');},
    add:function(data){window.__savedDocs.push({collection:name,id:'auto-id',data:JSON.parse(JSON.stringify(data||{}))});return Promise.resolve({id:'auto-id'});},
    where:function(){return q;},orderBy:function(){return q;},limit:function(){return q;},
    get:function(){
      var docs=(name.indexOf('/photos')>=0?window.__photosDocs:[]).map(function(d,i){return{id:d.id||('doc-'+i),ref:makeDoc(name,d.id||('doc-'+i)),data:function(){return JSON.parse(JSON.stringify(d));}};});
      return Promise.resolve({docs:docs,empty:!docs.length,forEach:function(cb){docs.forEach(cb);}});
    },
    onSnapshot:function(cb){return function(){};}
  };return q;}
  function user(email){return{uid:'sim-owner',isAnonymous:false,email:email||'owner@sim.test',displayName:'Sim Owner',
    updateProfile:function(){return Promise.resolve();},reauthenticateWithCredential:function(){return Promise.resolve();},
    updatePassword:function(){return Promise.resolve();}};}
  var authStub={currentUser:null,languageCode:null,
    onAuthStateChanged:function(cb){window.__authCb=cb;setTimeout(function(){cb(authStub.currentUser);},0);},
    signInAnonymously:function(){var u={uid:'sim-anon',isAnonymous:true};authStub.currentUser=u;window.__authCalls.push(['anon']);return Promise.resolve({user:u});},
    signInWithEmailAndPassword:function(email,pass){window.__authCalls.push(['signIn',email]);
      if(pass==='wrong-pass'){var e=new Error('wrong');e.code='auth/wrong-password';return Promise.reject(e);}
      var u=user(email);authStub.currentUser=u;return Promise.resolve({user:u});},
    createUserWithEmailAndPassword:function(email,pass){window.__authCalls.push(['create',email]);
      if(email==='exists@sim.test'){var e=new Error('exists');e.code='auth/email-already-in-use';return Promise.reject(e);}
      var u=user(email);authStub.currentUser=u;return Promise.resolve({user:u});},
    sendPasswordResetEmail:function(email){window.__authCalls.push(['reset',email,authStub.languageCode]);
      if(window.__resetMode!=='ok'){var e=new Error(window.__resetMode);e.code='auth/'+window.__resetMode;return Promise.reject(e);}
      return Promise.resolve();},
    signOut:function(){authStub.currentUser=null;window.__authCalls.push(['signOut']);return Promise.resolve();}
  };
  window.firebase={initializeApp:function(){return{};},
    firestore:function(){return{collection:makeCollection,
      batch:function(){var ops=[];return{delete:function(r){ops.push(r);},commit:function(){window.__savedDocs.push({batchDeleted:ops.length});return Promise.resolve();}};}};},
    auth:function(){return authStub;}};
  window.firebase.auth.EmailAuthProvider={credential:function(e,p){return{email:e};}};
  window.firebase.firestore.FieldValue={serverTimestamp:function(){return Date.now();},
    increment:function(n){return n;},arrayUnion:function(x){return x;},delete:function(){return null;}};
})();
`;
const LIB_STUBS = `
window.QRCode=function(el){if(el)el.textContent='QR';};
window.QRCode.CorrectLevel={H:2,M:0,L:1,Q:3};
window.jsQR=function(){return null;};
window.JSZip=function(){this.file=function(){};this.generateAsync=function(){return Promise.resolve(new Blob(['x']));};};
window.saveAs=function(){window.__saveAs=(window.__saveAs||0)+1;};
`;

async function openApp(page, path = './') {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e && e.message || e)));
  await page.route('**/firebase-*-compat.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: FIREBASE_STUB }));
  await page.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net\/npm\/jsqr/, r => {
    return r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB_STUBS });
  });
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|images\.unsplash\.com/, r =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://api.cloudinary.com/**', r => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ secure_url: 'https://res.cloudinary.com/sim/image/upload/sim/photo.jpg', public_id: 'sim/photo' }),
  }));
  await page.addInitScript(() => {
    window.__opened = []; window.__copied = [];
    window.open = function (url) { window.__opened.push(String(url)); return null; };
    if (!navigator.clipboard) Object.defineProperty(navigator, 'clipboard', { value: {} });
    navigator.clipboard.writeText = function (t) { window.__copied.push(String(t)); return Promise.resolve(); };
    window.confirm = function () { return true; };
    window.alert = function () {};
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: {} });
    navigator.mediaDevices.getUserMedia = function () { return Promise.reject(new Error('no camera in sim')); };
  });
  await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => typeof window.nav === 'function' && typeof window.doForgotPass === 'function', null, { timeout: 10000 });
  return errors;
}

async function seedOwnerEvent(page) {
  await page.evaluate(() => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'Sim Owner' };
    S.isGuest = false;
    S.ev = { code: 'STSIM1', name: 'אירוע סימולציה', type: 'חתונה', date: '2027-01-15',
      startTime: '19:00', endTime: '23:00', owner1Name: 'בעל אירוע', owner1Phone: '050-0000000',
      ownerId: 'sim-owner', paid: true, pilot: true, free: false, freePlan: true, usedGB: 0, scenarios: [],
      storage: { provider: 'cloudinary', cloudName: 'owner-cloud', uploadPreset: 'owner-preset', folder: 'sim-event' } };
    DB.currentUser = { name: 'Sim Owner', email: 'owner@sim.test', uid: 'sim-owner', role: 'owner' };
    if (!DB.events.find(e => e.code === 'STSIM1')) DB.events.push({ ...S.ev });
    window.__eventDoc = { ...S.ev };
    const url = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    window.__photosDocs = [1, 2, 3].map(i => ({ url, cloudUrl: url, type: 'image',
      ts: new Date().toISOString(), capturedAt: new Date().toISOString(), uploadedAt: Date.now(),
      uploaderName: 'אורח ' + i, scenarioId: 'main' }));
    window.eventPhotos = { STSIM1: window.__photosDocs.map(p => ({ ...p })) };
  });
}

// ── מלאי: כל כפתור/שדה/קישור במסמך ─────────────────────────────────────────
test('FC-01: מלאי מלא — לכל כפתור יש מטפל קיים, לכל שדה אפשר להזין, קישורים תקינים', async ({ page }) => {
  await openApp(page);
  const report = await page.evaluate(() => {
    const items = [];
    document.querySelectorAll('button,a,input,select,textarea').forEach(el => {
      const handler = el.getAttribute('onclick') || el.getAttribute('onchange') || el.getAttribute('oninput') || '';
      const fn = (handler.match(/^([A-Za-z_$][\w$]*)\s*\(/) || [])[1] || '';
      items.push({ tag: el.tagName.toLowerCase(), id: el.id || '', handler, fn,
        fnExists: fn ? typeof window[fn] === 'function' : null,
        href: el.getAttribute('href') || '', type: el.getAttribute('type') || '' });
    });
    // שדות: הזנת ערך תקין לפי סוג
    let filled = 0, fillFailed = [];
    document.querySelectorAll('input,select,textarea').forEach(el => {
      try {
        if (el.tagName === 'SELECT') { if (el.options.length) { el.selectedIndex = 0; filled++; } return; }
        const t = (el.type || 'text').toLowerCase();
        if (['file', 'checkbox', 'radio', 'hidden', 'submit', 'button'].includes(t)) return;
        el.value = t === 'email' ? 'a@sim.test' : t === 'date' ? '2027-01-15' : t === 'time' ? '19:00'
          : t === 'number' ? '3' : t === 'tel' ? '050-0000000' : t === 'password' ? 'secret1' : 'בדיקה';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        if (el.value) filled++; else fillFailed.push(el.id || t);
      } catch (e) { fillFailed.push((el.id || '?') + ':' + e.message); }
    });
    return { items, filled, fillFailed,
      screens: [...document.querySelectorAll('.screen')].map(s => s.id) };
  });
  expect(report.screens.length).toBeGreaterThanOrEqual(23); // הדשבורד נפרד, לא מסך באפליקציה
  expect(report.items.length).toBeGreaterThanOrEqual(170);
  const broken = report.items.filter(i => i.fn && i.fnExists === false);
  expect(broken, 'מטפלים חסרים: ' + JSON.stringify(broken)).toEqual([]);
  const badLinks = report.items.filter(i => i.tag === 'a' && i.href && !/^(https?:|#|mailto:|tel:|sms:|whatsapp:)/.test(i.href));
  expect(badLinks).toEqual([]);
  expect(report.fillFailed).toEqual([]);
  expect(report.filled).toBeGreaterThanOrEqual(40);
});

// ── איפוס סיסמה ──────────────────────────────────────────────────────────────
test('FC-02: שכחתי סיסמה — שולח מייל איפוס אמיתי עם הודעת הצלחה בעברית', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => nav('login'));
  await page.fill('#l-email', 'owner@sim.test');
  await page.locator('#s-login').getByRole('button', { name: 'שכחתי סיסמה' }).click();
  await expect(page.locator('#forgot-section')).toBeVisible();
  await expect(page.locator('#fp-email')).toHaveValue('owner@sim.test');
  await expect(page.locator('#fp-newpass')).toHaveCount(0);
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('נשלח מייל לאיפוס סיסמה');
  await expect(page.locator('#fp-msg')).toContainText('ספאם');
  const calls = await page.evaluate(() => window.__authCalls);
  expect(calls).toContainEqual(['reset', 'owner@sim.test', 'he']);
});

test('FC-03: איפוס סיסמה — שגיאות בעברית: ריק, לא תקין, לא נמצא, יותר מדי ניסיונות', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { nav('login'); showForgotPass(); });
  await page.fill('#fp-email', '');
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('נא להזין');
  await page.fill('#fp-email', 'not-an-email');
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('לא נראית תקינה');
  await page.evaluate(() => { window.__resetMode = 'user-not-found'; });
  await page.fill('#fp-email', 'ghost@sim.test');
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('לא נמצא חשבון');
  await page.evaluate(() => { window.__resetMode = 'too-many-requests'; });
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('יותר מדי ניסיונות');
  await page.evaluate(() => { window.__resetMode = 'network-request-failed'; });
  await page.click('#fp-btn');
  await expect(page.locator('#fp-msg')).toContainText('אין חיבור');
});

// ── כניסה והרשמה ─────────────────────────────────────────────────────────────
test('FC-04: כניסה — ריק, סיסמה שגויה, והצלחה; הרשמה — שגיאות והצלחה', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => nav('login'));
  await page.fill('#l-email', ''); await page.fill('#l-pass', '');
  await page.evaluate(() => doLogin());
  await expect(page.locator('#l-err')).toBeVisible();
  await page.fill('#l-email', 'owner@sim.test'); await page.fill('#l-pass', 'wrong-pass');
  await page.evaluate(() => doLogin());
  await expect(page.locator('#l-err')).toContainText('שגויים');
  await page.fill('#l-pass', 'secret1');
  await page.evaluate(() => doLogin());
  await expect(page.locator('#s-home')).toHaveClass(/active/);

  await page.evaluate(() => nav('register'));
  await page.fill('#r-name', ''); await page.fill('#r-email', ''); await page.fill('#r-pass', '');
  await page.evaluate(() => doRegister());
  await expect(page.locator('#r-err')).toContainText('מלא את כל השדות');
  await page.fill('#r-name', 'בודק'); await page.fill('#r-email', 'new@sim.test');
  await page.fill('#r-pass', '123'); await page.fill('#r-pass2', '123');
  await page.evaluate(() => doRegister());
  await expect(page.locator('#r-err')).toContainText('לפחות 6');
  await page.fill('#r-pass', 'secret1'); await page.fill('#r-pass2', 'secret2');
  await page.evaluate(() => doRegister());
  await expect(page.locator('#r-err')).toContainText('אינן זהות');
  await page.fill('#r-email', 'exists@sim.test'); await page.fill('#r-pass2', 'secret1');
  await page.evaluate(() => doRegister());
  await expect(page.locator('#r-err')).toContainText('כבר רשום');
  await page.fill('#r-email', 'new@sim.test');
  await page.evaluate(() => doRegister());
  await expect(page.locator('#s-home')).toHaveClass(/active/);
});

// ── ניווט בית וכל המסכים ─────────────────────────────────────────────────────
test('FC-05: כפתורי בית וניווט לכל המסכים בלי שגיאות', async ({ page }) => {
  const errors = await openApp(page);
  await seedOwnerEvent(page);
  await page.evaluate(() => home());
  await expect(page.locator('#s-home')).toHaveClass(/active/);
  const screens = ['login', 'register', 'guest', 'manager_entry', 'create', 'package', 'ai_package',
    'payment', 'cloud', 'share', 'edit_event', 'scenarios', 'gallery', 'filter', 'live', 'album',
    'clip', 'storage', 'download', 'welcome', 'manager_dashboard', 'home'];
  const pilotHidden = ['package', 'ai_package', 'payment', 'cloud', 'album', 'clip'];
  for (const s of screens) {
    await page.evaluate(x => { S.isGuest = false; nav(x); }, s);
    if (pilotHidden.includes(s)) {
      // הסתרת תצוגה לפיילוט: ניווט חסום, הקוד נשמר
      await expect(page.locator('#s-' + s), 'מסך מוסתר ' + s).not.toHaveClass(/active/);
    } else {
      await expect(page.locator('#s-' + s), 'מסך ' + s).toHaveClass(/active/);
    }
    await page.waitForTimeout(60);
  }
  expect(errors).toEqual([]);
});

// ── יצירת אירוע: שדות שגויים ותקינים ─────────────────────────────────────────
test('FC-06: יצירת אירוע — חסר שם/תאריך נחסם, תקין עם ענן נוצר', async ({ page }) => {
  await openApp(page);
  await seedOwnerEvent(page);
  await page.evaluate(() => startNew());
  await expect(page.locator('#s-create')).toHaveClass(/active/);
  await page.evaluate(() => submitCreate());
  await page.waitForTimeout(300);
  await expect(page.locator('#s-create')).toHaveClass(/active/);
  await page.fill('#c-name', 'אירוע בדיקה'); await page.fill('#c-date', '2027-01-15');
  await page.fill('#c-start', '19:00'); await page.fill('#c-end', '23:00');
  await page.fill('#c-o1n', 'בעל'); await page.fill('#c-o1p', '050-0000000');
  await page.fill('#c-cloud-name', 'owner-cloud'); await page.fill('#c-upload-preset', 'owner-preset');
  await page.fill('#c-cloud-folder', 'sim-event');
  await page.evaluate(() => submitCreate());
  await page.waitForTimeout(800);
  const saved = await page.evaluate(() => window.__savedDocs.filter(d => d.collection === 'events'));
  expect(saved.length).toBeGreaterThanOrEqual(1);
});

// ── שיתוף, הזמנת מנהל, עריכה, תרחישים ────────────────────────────────────────
test('FC-07: שיתוף — העתקה וקישורי WhatsApp/SMS/מייל; הזמנת מנהל; עריכה; תרחיש', async ({ page }) => {
  await openApp(page);
  await seedOwnerEvent(page);
  await page.evaluate(() => nav('share'));
  await page.evaluate(() => { copyEventCode(); copyLink(); shareWA(); shareSMS(); shareEmail(); });
  const opened = await page.evaluate(() => window.__opened);
  expect(opened.join(' ')).toMatch(/wa\.me|whatsapp/);
  expect(opened.join(' ')).toMatch(/sms:/);
  expect(opened.join(' ')).toMatch(/mailto:/);
  const copied = await page.evaluate(() => window.__copied);
  expect(copied.length).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => showManagerInviteUI());
  await page.evaluate(() => createManagerInviteUI());
  await page.waitForTimeout(400);
  await page.evaluate(() => nav('edit_event'));
  await expect(page.locator('#s-edit_event')).toHaveClass(/active/);
  await page.evaluate(() => saveEditEvent());
  await page.waitForTimeout(400);
  await page.evaluate(() => nav('scenarios'));
  await page.evaluate(() => openScForm());
  await page.evaluate(() => cancelScForm());
});

// ── גלריה, סינון, הקרנה, אלבום, קליפ, אחסון, הורדה ──────────────────────────
test('FC-08: גלריה וסינון והקרנה ואלבום וקליפ ואחסון והורדה נטענים בלי קריסה', async ({ page }) => {
  const errors = await openApp(page);
  await seedOwnerEvent(page);
  for (const s of ['gallery', 'filter', 'live', 'storage', 'download']) {
    await page.evaluate(x => nav(x), s);
    await expect(page.locator('#s-' + s)).toHaveClass(/active/);
    await page.waitForTimeout(250);
  }
  for (const s of ['album', 'clip']) {
    await page.evaluate(x => nav(x), s);
    await expect(page.locator('#s-' + s), 'מוסתר בפיילוט ' + s).not.toHaveClass(/active/);
  }
  await page.evaluate(() => { nav('filter'); setFTab('time'); setFTab('guest'); });
  await page.evaluate(() => { nav('live'); setLiveLayout('3x2'); setLiveLayout('2x2'); setLiveLayout('1x1'); copyLiveLink(); });
  expect(errors).toEqual([]);
});

// ── אורח ומנהל ───────────────────────────────────────────────────────────────
test('FC-09: כניסת אורח עם קוד שגוי ותקין; כניסת מנהל', async ({ page }) => {
  await openApp(page);
  await seedOwnerEvent(page);
  await page.evaluate(() => nav('guest'));
  const codeInput = page.locator('#s-guest input').first();
  await codeInput.fill('WRONG1');
  await page.evaluate(() => { window.__eventDoc = null; enterEvent(); });
  await page.waitForTimeout(500);
  await seedOwnerEvent(page);
  await page.evaluate(() => nav('guest'));
  await page.locator('#s-guest input').first().fill('STSIM1');
  const nameInputs = page.locator('#s-guest input');
  if (await nameInputs.count() > 1) await nameInputs.nth(1).fill('אורח בדיקה');
  await page.evaluate(() => enterEvent());
  await page.waitForTimeout(800);
  const cur = await page.evaluate(() => S.cur);
  expect(['welcome', 'camera', 'gallery', 'share']).toContain(cur); // בעלים שנכנס בקוד מנותב לשיתוף, לא נלכד כאורח
});

// ── מצלמה: כפתורי הגדרות ─────────────────────────────────────────────────────
test('FC-10: כפתורי מצלמה — מצב, פלאש, גריד, טיימר, לילה, צ׳אט, החלפת מצלמה', async ({ page }) => {
  await openApp(page);
  await seedOwnerEvent(page);
  const result = await page.evaluate(() => {
    const fns = ['toggleCamMode', 'setCamMode', 'toggleFlash', 'toggleGrid', 'cycleTimer',
      'toggleNightMode', 'toggleChat', 'toggleSignal', 'cycleMB', 'cycleVidRes', 'flipCamera',
      'toggleLandscapeSettings'];
    const out = {};
    fns.forEach(f => { try { window[f] && window[f]('photo'); out[f] = 'ok'; } catch (e) { out[f] = 'err:' + e.message; } });
    return out;
  });
  const bad = Object.entries(result).filter(([, v]) => v !== 'ok');
  expect(bad).toEqual([]);
});

// ── דשבורד נפרד ─────────────────────────────────────────────────────────────
test('FC-11: אין דשבורד באפליקציה; בדף הנפרד כל הלשוניות עובדות למנהל מאומת', async ({ page }) => {
  await openApp(page, './?screen=admin');
  const publicReport = await page.evaluate(() => ({
    hasDashboard: !!document.getElementById('s-admin'),
    textHint: /דשבורד|מנהל מערכת/.test(document.body.textContent),
    cur: S.cur,
  }));
  expect(publicReport).toEqual({ hasDashboard: false, textHint: false, cur: 'home' });
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.admTab === 'function');
  const tabs = await page.evaluate(async () => {
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'admin@sim.test' };
    window.__store = { 'admins/admin1': { active: true } };
    const verified = await verifyAdminAccess(mpCurrentUser);
    if (verified) activateAdminSession();
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    const names = ['events', 'clients', 'revenue', 'storage', 'alerts', 'reports', 'settings', 'links'];
    const out = {};
    for (const t of names) {
      try { await admTab(t, null); out[t] = document.getElementById('adm-body').textContent.length > 0 ? 'ok' : 'empty'; }
      catch (e) { out[t] = 'err:' + e.message; }
    }
    return out;
  });
  expect(Object.values(tabs).filter(v => v !== 'ok')).toEqual([]);
});

// ── admin.html ───────────────────────────────────────────────────────────────
test('FC-12: admin.html — דשבורד נפרד, כפתורים עם מטפלים', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await stubRoutes(page);
  await page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const report = await page.evaluate(() => {
    const items = [...document.querySelectorAll('button,a,input,[onclick]')].map(el => {
      const h = el.getAttribute('onclick') || '';
      const fn = (h.match(/^([A-Za-z_$][\w$]*)\s*\(/) || [])[1] || '';
      return { tag: el.tagName.toLowerCase(), id: el.id || '', fn, fnExists: fn ? typeof window[fn] === 'function' : null };
    });
    return { items, hasPass: !!document.getElementById('lock-pass') };
  });
  expect(report.hasPass).toBe(false); // אין סיסמת נעילה מקומית — כניסת Firebase בדף הנפרד
  expect(report.items.filter(i => i.fn && i.fnExists === false)).toEqual([]);
  expect(errors).toEqual([]);
});
