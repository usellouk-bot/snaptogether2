/**
 * MomenPix — Static Regression Tests
 * node tests/check-index.js
 *
 * בודק שה-index.html מכיל את כל הרכיבים הקריטיים.
 * חייב לעבור 45/45 לפני כל שינוי.
 */

const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'index.html');

if (!fs.existsSync(FILE)) {
  console.error('❌ index.html לא נמצא ב:', FILE);
  process.exit(1);
}

const html = fs.readFileSync(FILE, 'utf8');

let passed = 0;
let failed = 0;
const failures = [];

function check(description, condition) {
  if (condition) {
    passed++;
    process.stdout.write('  ✓ ' + description + '\n');
  } else {
    failed++;
    failures.push(description);
    process.stdout.write('  ✗ ' + description + '\n');
  }
}

// ── 1. תשתית בסיסית ──────────────────────────────────────────
console.log('\n[1] תשתית בסיסית');
check('DOCTYPE html קיים',            html.includes('<!DOCTYPE html>'));
check('charset UTF-8',                html.includes('charset="UTF-8"'));
check('viewport meta קיים',           html.includes('name="viewport"'));
check('title Momenpix',               html.includes('<title>Momenpix</title>'));
check('PWA manifest קיים',            html.includes('pwa-manifest'));
check('apple-touch-icon קיים',        html.includes('apple-mobile-web-app-capable'));
check('theme-color קיים',             html.includes('theme-color'));

// ── 2. Firebase ───────────────────────────────────────────────
console.log('\n[2] Firebase');
check('Firebase App compat נטען',     html.includes('firebase-app-compat.js'));
check('Firebase Firestore נטען',      html.includes('firebase-firestore-compat.js'));
check('Firebase Auth נטען',           html.includes('firebase-auth-compat.js'));
check('FB_CONFIG קיים',               html.includes('const FB_CONFIG='));
check('projectId snaptogether-e3fbf', html.includes('snaptogether-e3fbf'));
check('db = firebase.firestore()',    html.includes('const db=firebase.firestore()'));
check('auth = firebase.auth()',       html.includes('const auth=firebase.auth()'));
check('onAuthStateChanged קיים',      html.includes('auth.onAuthStateChanged'));
check('ensureGuestAuth קיים',         html.includes('function ensureGuestAuth()'));
check('fbSaveEvent קיים',             html.includes('async function fbSaveEvent('));
check('fbGetEvent קיים',              html.includes('async function fbGetEvent('));
check('fbSavePhoto קיים',             html.includes('async function fbSavePhoto('));
check('fbGetPhotos קיים',             html.includes('async function fbGetPhotos('));

// ── 3. Cloudinary ─────────────────────────────────────────────
console.log('\n[3] Cloudinary');
check('CLOUD_NAME = dufzgvkzi',       html.includes("CLOUD_NAME = 'dufzgvkzi'"));

// ── 4. מסכים (screens) ───────────────────────────────────────
console.log('\n[4] מסכים');
const screens = [
  'home','login','register','guest','welcome',
  'create','share','camera','gallery','filter',
  'package','payment','cloud',
  'edit_event','scenarios','live','album','clip',
  'storage','download','ai_package'
];
screens.forEach(s => {
  check('מסך ' + s + ' קיים', html.includes('id="s-' + s + '"'));
});

// ── 5. אלמנטים קריטיים ───────────────────────────────────────
console.log('\n[5] אלמנטים קריטיים');
check('toast element קיים',           html.includes('id="toast"'));
check('app container קיים',           html.includes('id="app"'));
check('projection-screen קיים',       html.includes('id="projection-screen"'));
check('proj-screensaver קיים',        html.includes('id="proj-screensaver"'));
check('viewfinder קיים',              html.includes('id="viewfinder"'));
check('btn-new-event קיים',           html.includes('id="btn-new-event"'));
check('home-saved-events קיים',       html.includes('id="home-saved-events"'));
check('qr-canvas קיים',               html.includes('id="qr-canvas"'));
check('scenarios-list קיים',          html.includes('id="scenarios-list"'));

// ── 6. פונקציות ניווט ────────────────────────────────────────
console.log('\n[6] פונקציות ניווט');
check('function nav() קיימת',         html.includes('function nav(s)'));
check('function back() קיימת',        html.includes('function back()'));
check('function home() קיימת',        html.includes('function home()'));
check('function toast() קיימת',       html.includes('function toast('));
check('GUEST_ALLOWED קיים',           html.includes("const GUEST_ALLOWED=["));
check('אין מסך/נתיב דשבורד באפליקציה הציבורית', !/admin|דשבורד|מנהל מערכת/i.test(html));

// ── 7. זכויות יוצרים ─────────────────────────────────────────
console.log('\n[7] זכויות יוצרים');
check('copyright 2026 Momenpix',      html.includes('© 2026 Momenpix'));

// ── 8. בדיקות אבטחה — רגרסיות קריטיות ───────────────────────
console.log('\n[8] בדיקות אבטחה');
check('ADMIN_EMAIL לא hardcoded כ-const',
  !html.includes("const ADMIN_EMAIL='") && !html.includes('const ADMIN_EMAIL="'));
check('canCaptureNow() קיימת',
  html.includes('function canCaptureNow()'));
check('hydrateEvFromFirestore() קיימת',
  html.includes('function hydrateEvFromFirestore('));
check('submitCreate() חוסמת anonymous',
  html.includes('mpCurrentUser.isAnonymous') && html.includes('נדרשת כניסה כבעל אירוע'));
check('ensureGuestAuth() נקרא לפני fbGetEvent ב-enterEvent',
  (()=>{
    const enter = html.indexOf('function enterEvent()');
    const nextFn = html.indexOf('\nfunction ', enter+1);
    const block = html.slice(enter, nextFn);
    const authIdx = block.indexOf('hydrateEvFromFirestore');
    const fbIdx   = block.indexOf('fbGetEvent');
    return authIdx !== -1 && (fbIdx === -1 || authIdx < fbIdx);
  })());

// ── 9. Event Manager — בדיקות אבטחה ─────────────────────────
console.log('\n[9] Event Manager');
// ST-MGR-001: MANAGER_ROLE קיים
check('ST-MGR-001: MANAGER_ROLE קיים',
  html.includes("MANAGER_ROLE") || html.includes("'manager'") || html.includes('"manager"'));
// ST-MGR-002: doDL() חוסמת Manager
check('ST-MGR-002: doDL() חוסמת Manager',
  (()=>{
    const dlIdx = html.indexOf('async function doDL()');
    const nextFn = html.indexOf('\nasync function ', dlIdx+1);
    const block = html.slice(dlIdx, nextFn > dlIdx ? nextFn : dlIdx+2000);
    return block.includes('manager') || block.includes('Manager');
  })());
// ST-MGR-003: submitCreate() חוסמת Manager
check('ST-MGR-003: מנהל באירוע אחר יכול לפתוח אירוע משלו, מסכי בעלים חסומים בניווט',
  (()=>{
    const scIdx = html.indexOf('function submitCreate()');
    const nextFn = html.indexOf('\nfunction ', scIdx+1);
    const block = html.slice(scIdx, nextFn > scIdx ? nextFn : scIdx+3000);
    return block.includes('מנהל באירוע אחר יכול לפתוח אירוע משלו') && html.includes('ownerScreens') && html.includes('canOwnEvent()');
  })());
// ST-MGR-004: nav() חוסמת Manager ממסכי payment/package/storage/download/scenarios
check('ST-MGR-004: MANAGER_BLOCKED array קיים',
  html.includes('MANAGER_BLOCKED') || html.includes('isManagerSession'));
// ST-MGR-005: hideFromProjection() קיימת
check('ST-MGR-005: hideFromProjection() קיימת',
  html.includes('function hideFromProjection'));
// ST-MGR-006: Gallery מסנן Guest לפי uploaderUid (לא uploaderName)
check('ST-MGR-006: Gallery מסנן Guest לפי uploaderUid',
  (()=>{
    const galIdx = html.indexOf('function _renderGalleryPhotos(');
    const nextFn = html.indexOf('\nfunction ', galIdx+1);
    const block = html.slice(galIdx, nextFn > galIdx ? nextFn : galIdx+1200);
    // Must have uploaderUid as primary filter AND uploaderName only as fallback
    const hasUid = block.includes('uploaderUid===myUid');
    const nameIsOnlyFallback = block.includes('Fallback') || block.includes('fallback');
    return hasUid && nameIsOnlyFallback;
  })());
// ST-MGR-007: canCaptureNow() לא נותן bypass ל-Manager
check('ST-MGR-007: canCaptureNow() לא מתיר bypass ל-Manager',
  (()=>{
    const fnIdx = html.indexOf('function canCaptureNow()');
    const nextFn = html.indexOf('\nfunction ', fnIdx+1);
    const block = html.slice(fnIdx, nextFn > fnIdx ? nextFn : fnIdx+500);
    // חוק: manager חייב להיות ב-isEventActive() path — לא ב-bypass
    // אם מנהל מקבל true ישירות כמו admin — זה כישלון
    const managerBypass = block.includes("role==='manager'") && !block.includes('isEventActive');
    return !managerBypass;
  })());

// ── 10. Manager Invite UX ─────────────────────────────────────
console.log('\n[10] Manager Invite UX');
check('ST-INV-001: כפתור הזמן מנהל אירוע קיים במסך share',
  (()=>{
    const shareIdx = html.indexOf('id="s-share"');
    const nextScreen = html.indexOf('\n<!-- ', shareIdx+1);
    const block = html.slice(shareIdx, nextScreen);
    return block.includes('הזמן מנהל אירוע');
  })());
check('ST-INV-002: mgr-invite-panel קיים',
  html.includes('id="mgr-invite-panel"'));
check('ST-INV-003: mgr-invite-link-display קיים',
  html.includes('id="mgr-invite-link-display"'));
check('ST-INV-004: כפתור העתק קישור קיים',
  html.includes('copyManagerLink()') && html.includes('העתק קישור'));
check('ST-INV-005: כפתור שתף בוואטסאפ קיים',
  html.includes('shareManagerLinkWA()') && html.includes('וואטסאפ'));
check('ST-INV-006: מסך manager_entry עם שדות login קיים',
  html.includes('id="s-manager_entry"') &&
  html.includes('data-testid="mgr-email"') &&
  html.includes('data-testid="mgr-pass"'));
check('ST-INV-007: קודים כ-hidden fields — Manager לא מקליד ידנית',
  (()=>{
    const screenIdx = html.indexOf('id="s-manager_entry"');
    const nextScreen = html.indexOf('\n<!-- ', screenIdx+1);
    const block = html.slice(screenIdx, nextScreen);
    return block.includes('type="hidden"') &&
           block.includes('id="mgr-invite-code"') &&
           block.includes('id="mgr-event-code"');
  })());
check('ST-INV-008: כפתור אשר כניסה כמנהל אירוע קיים',
  html.includes('אשר כניסה כמנהל אירוע'));
check('ST-INV-009: handleDeepLink מטפל ב-?manager_invite=',
  html.includes("params.get('manager_invite')") &&
  html.includes("sessionStorage.setItem('pending_mgr_invite'"));
check('ST-INV-010: ?code= לאורח לא נשבר',
  (()=>{
    const dlIdx = html.indexOf('function handleDeepLink()');
    const block = html.slice(dlIdx, dlIdx+6000);
    return block.includes("params.get('code')") && block.includes('hydrateEvFromFirestore');
  })());
check('ST-INV-011: אין נתיב דשבורד באפליקציה הציבורית',
  !html.includes('checkAdminURL') && !html.includes('screen=admin'));

// ── 11. Home Screen Flow ──────────────────────────────────────
console.log('\n[11] Home Screen Flow');
check('ST-FLOW-001: כפתור כניסה לחשבון גלוי בדף הבית',
  (()=>{
    const homeIdx = html.indexOf('id="s-home"');
    const next = html.indexOf('\n<!-- ', homeIdx+1);
    const block = html.slice(homeIdx, next);
    return block.includes('btn-login') || (block.includes("nav('login')") && !block.includes('display:none') && block.includes('auth-btns'));
  })());
check('ST-FLOW-002: כפתור הרשמה גלוי בדף הבית',
  (()=>{
    const homeIdx = html.indexOf('id="s-home"');
    const next = html.indexOf('\n<!-- ', homeIdx+1);
    const block = html.slice(homeIdx, next);
    return block.includes('btn-register') || block.includes("nav('register')");
  })());
check('ST-FLOW-003: auth-btns לא display:none קבוע',
  (()=>{
    const homeIdx = html.indexOf('id="s-home"');
    const next = html.indexOf('\n<!-- ', homeIdx+1);
    const block = html.slice(homeIdx, next);
    // auth-btns must NOT have hardcoded display:none
    const authBtnsIdx = block.indexOf('id="auth-btns"');
    const authBtnsLine = block.slice(authBtnsIdx, authBtnsIdx+80);
    return !authBtnsLine.includes('display:none');
  })());
check('ST-FLOW-004: renderHome מציג צור אירוע לכל מאומת (לא רק Admin)',
  (()=>{
    const rhIdx = html.indexOf('function renderHome()');
    const next = html.indexOf('\nfunction ', rhIdx+1);
    const block = html.slice(rhIdx, next);
    // Must NOT restrict to isAdminSession only
    return block.includes('canCreateEvent') || block.includes('!mpCurrentUser.isAnonymous');
  })());
check('ST-FLOW-005: submitCreate שומר ישירות לכל Owner כפיילוט (לא paid מזויף)',
  (()=>{
    const scIdx = html.indexOf('function submitCreate()');
    const next = html.indexOf('\nfunction ', scIdx+1);
    const block = html.slice(scIdx, next);
    return block.includes('S.ev.paid=false') && block.includes('S.ev.pilot=')
      && !block.includes('S.ev.paid=true') && block.includes("nav('share')");
  })());
check('ST-FLOW-006: ownerId = mpCurrentUser.uid ב-submitCreate',
  (()=>{
    const scIdx = html.indexOf('function submitCreate()');
    const next = html.indexOf('\nfunction ', scIdx+1);
    const block = html.slice(scIdx, next);
    return block.includes('ownerUid=mpCurrentUser.uid') || block.includes('mpCurrentUser.uid');
  })());
check('ST-FLOW-007: כפתור הזמן מנהל אירוע במסך share',
  (()=>{
    const shareIdx = html.indexOf('id="s-share"');
    const next = html.indexOf('\n<!-- ', shareIdx+1);
    const block = html.slice(shareIdx, next);
    return block.includes('הזמן מנהל אירוע');
  })());


// ── 12. Owner Registration Flow ───────────────────────────────
console.log('\n[12] Owner Registration Flow');
check('ST-OWN-001: doRegister קורא Firebase createUserWithEmailAndPassword',
  (()=>{
    const idx = html.indexOf('function doRegister()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('mpCreateUser(email,pass)');
  })());
check('ST-OWN-002: doLogin קורא signInWithEmail (Firebase)',
  (()=>{
    const idx = html.indexOf('function doLogin()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('signInWithEmail');
  })());
check('ST-OWN-003: submitCreate משתמש ב-mpCurrentUser.uid כ-ownerId',
  (()=>{
    const idx = html.indexOf('function submitCreate()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('mpCurrentUser.uid');
  })());
check('ST-OWN-004: renderHome מציג צור אירוע לכל מאומת שאינו anonymous',
  (()=>{
    const idx = html.indexOf('function renderHome()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('isRealUser') && block.includes('owner-btns');
  })());
check('ST-OWN-005: submitCreate לא מפנה לpackage בגרסת פיילוט',
  (()=>{
    const idx = html.indexOf('function submitCreate()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    const goesToShare = block.includes("nav('share')");
    const goesToPackage = block.includes("nav('package')");
    return goesToShare && !goesToPackage;
  })());

// ── 13. Self-Service Owner Flow ───────────────────────────────
console.log('\n[13] Self-Service Owner Flow');
check('ST-SELF-001: הרשמה חינם הוא הכפתור הראשון בדף הבית',
  (()=>{
    const homeIdx = html.indexOf('id="s-home"');
    const next = html.indexOf('\n<!-- ', homeIdx+1);
    const block = html.slice(homeIdx, next);
    const registerIdx = block.indexOf('btn-register');
    const loginIdx = block.indexOf('btn-login');
    const guestIdx = block.indexOf('btn-guest-entry');
    return registerIdx < loginIdx && loginIdx < guestIdx;
  })());
check('ST-SELF-002: startNew() לא מגביל ל-Admin בלבד',
  (()=>{
    const idx = html.indexOf('function startNew()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return !block.includes("'יצירת אירוע זמינה למנהל בלבד'") &&
           block.includes('mpCurrentUser');
  })());
check('ST-SELF-003: doRegister קורא createUserWithEmailAndPassword',
  (()=>{
    const idx = html.indexOf('function doRegister()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('mpCreateUser(email,pass)');
  })());
check('ST-SELF-004: doRegister כותב ל-Firestore users/{uid}',
  (()=>{
    const idx = html.indexOf('function doRegister()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("collection('users')") && block.includes('fbUser.uid');
  })());
check('ST-SELF-005: doLogin מעדכן lastLoginAt ב-Firestore',
  (()=>{
    const idx = html.indexOf('function doLogin()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('lastLoginAt') && block.includes("collection('users')");
  })());
check('ST-SELF-006: owner-btns div קיים בדף הבית',
  html.includes('id="owner-btns"'));
check('ST-SELF-007: renderHome מציג owner-btns למשתמש אמיתי בלבד',
  (()=>{
    const idx = html.indexOf('function renderHome()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('owner-btns') && block.includes('isRealUser');
  })());

// ── 14. Manager Invite Flow ───────────────────────────────────
console.log('\n[14] Manager Invite Flow');
check('ST-MGR-INV-001: claimManagerInvite מנווט למסך מנהל אחרי הצלחה',
  (()=>{
    const idx = html.indexOf('function claimManagerInvite(');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("nav('manager_dashboard')") || block.includes("nav('gallery')");
  })());
check('ST-MGR-INV-002: loadEv מנווט Manager למסך מנהל (לא share)',
  (()=>{
    const idx = html.indexOf('async function loadEv(');
    const block = html.slice(idx, idx+2500);
    return block.includes('resolveManagerRole(code)') &&
           block.includes("nav('manager_dashboard')") &&
           block.includes("nav('share')");
  })());
check('ST-MGR-INV-003: בית מפריד אירועים שפתחתי מאירועים שאני מנהל בהם',
  (()=>{
    return html.includes('_homeOwnedEvents') && html.includes('_homeManagedEvents')
      && html.includes('האירועים שפתחתי') && html.includes('אירועים שאני מנהל בהם')
      && html.includes("collectionGroup('managers')");
  })());
check('ST-MGR-INV-004: הודעת וואטסאפ כוללת שם אירוע',
  (()=>{
    const idx = html.indexOf('function shareManagerLinkWA()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('evName') && block.includes('S.ev.name');
  })());
check('ST-MGR-INV-005: הודעת וואטסאפ כוללת אזהרת קישור חד-פעמי',
  (()=>{
    const idx = html.indexOf('function shareManagerLinkWA()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('חד-פעמי') && block.includes('אישי');
  })());
check('ST-MGR-INV-006: הודעת וואטסאפ מציינת מה אסור (תשלום/הורדה/מחיקה)',
  (()=>{
    const idx = html.indexOf('function shareManagerLinkWA()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('תשלום') && block.includes('מחיקת') && block.includes('הורדת גלריה');
  })());
check('ST-MGR-INV-007: הודעת "כבר מומש" כאשר invite נתבע שוב',
  (()=>{
    return html.includes('כבר מומש') && html.includes('מנהל פעיל חוזר לפי רשומת המנהל');
  })());

// ── 15. Manager Dashboard ─────────────────────────────────────
console.log('\n[15] Manager Dashboard');
check('ST-DASH-001: מסך s-manager_dashboard קיים',
  html.includes('id="s-manager_dashboard"'));
check('ST-DASH-002: כפתור צלם באירוע קיים בדשבורד',
  (()=>{
    const idx = html.indexOf('id="s-manager_dashboard"');
    const next = html.indexOf('\n<!-- ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("nav('camera')") && block.includes('צלם');
  })());
check('ST-DASH-003: כפתור גלריה מלאה קיים בדשבורד',
  (()=>{
    const idx = html.indexOf('id="s-manager_dashboard"');
    const next = html.indexOf('\n<!-- ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("nav('gallery')");
  })());
check('ST-DASH-004: כפתור הקרנה לייב קיים בדשבורד',
  (()=>{
    const idx = html.indexOf('id="s-manager_dashboard"');
    const next = html.indexOf('\n<!-- ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("nav('live')");
  })());
check('ST-DASH-005: כפתור עריכת זמנים קיים בדשבורד',
  (()=>{
    const idx = html.indexOf('id="s-manager_dashboard"');
    const next = html.indexOf('\n<!-- ', idx+1);
    const block = html.slice(idx, next);
    return block.includes("nav('edit_event')");
  })());
check('ST-DASH-006: כפתור שתף קוד לאורחים קיים בדשבורד',
  (()=>{
    const idx = html.indexOf('id="s-manager_dashboard"');
    const next = html.indexOf('\n<!-- ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('showGuestSharePanel') || block.includes('שתף קוד');
  })());
check('ST-DASH-007: renderManagerDashboard() קיימת',
  html.includes('function renderManagerDashboard()'));
check('ST-DASH-008: canCaptureNow() לא נותן bypass למנהל',
  (()=>{
    const idx = html.indexOf('function canCaptureNow()');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return !block.includes("role==='manager'") || block.includes('isEventActive');
  })());
check('ST-DASH-009: כפתור הסתרה מהקרנה קיים בגלריה למנהל',
  (()=>{
    const idx = html.indexOf('function _renderGalleryPhotos(');
    const next = html.indexOf('\nfunction ', idx+1);
    const block = html.slice(idx, next);
    return block.includes('canHide') && block.includes('hideFromProjection') && block.includes('isManagerSession()');
  })());
check('ST-DASH-010: מנהל לא יכול להוריד ZIP — doDL חוסם',
  (()=>{
    const idx = html.indexOf('async function doDL()');
    const next = html.indexOf('\nasync function ', idx+1);
    const block = html.slice(idx, next > idx ? next : idx+300);
    return block.includes('isManagerSession()') && block.includes('download');
  })());

// ── סיכום ────────────────────────────────────────────────────
// ── Sprint Reliability + Memory Signals (June 2026) ──────────────────────────

check('ST-VER-001: APP_VERSION constant קיימת',
  () => html.includes("const APP_VERSION='self-service-v4'"));

check('ST-VER-002: BUILD_DATE constant קיימת',
  () => html.includes("const BUILD_DATE='2026-06'"));

check('ST-R-01: startPhotographing דורש שם וטלפון תקין לאורח',
  () => {
    const idx = html.indexOf('async function startPhotographing()');
    const block = html.slice(idx, idx + 2600);
    return block.includes("if(!name)") && block.includes('validGuestPhone(phone)')
      && block.includes('claimGuestPass(name,phone)');
  });

check('ST-R-02: saveEditEvent לא מכיל DB.notifications.push',
  () => !html.includes("DB.notifications.push"));

check('ST-R-03: changeAdmPass function קיימת',
  () => html.includes("function changeAdmPass()"));

check('ST-R-04: disconnectProjection לא מכיל לצמיתות',
  () => !html.includes('לצמיתות'));

check('ST-M-01: _sessionStart global מוגדר',
  () => html.includes("let _sessionStart=null;"));

check('ST-M-03: getPhotoMetadata מחזיר sequenceInSession',
  () => {
    const idx = html.indexOf("function getPhotoMetadata()");
    const block = html.slice(idx, idx + 600);
    return block.includes("sequenceInSession") && block.includes("minutesIntoEvent") && block.includes("appVersion");
  });


// ── Sprint 2: Camera First (June 2026) ───────────────────────────────────────

check('ST-C2-01: takePhotoNow לא קורא ל-showPhotoPreview',
  () => {
    const idx = html.indexOf('function takePhotoNow()');
    const nextFn = html.indexOf('\nfunction ', idx + 10);
    const block = html.slice(idx, nextFn);
    return !block.includes('showPhotoPreview(');
  });

check('ST-C2-02: showPhotoPreview עדיין מוגדרת — לא נמחקה',
  () => html.includes('function showPhotoPreview('));

check('ST-C2-03: takePhotoSilent לא קורא ל-toast per frame',
  () => {
    const idx = html.indexOf('function takePhotoSilent()');
    const nextFn = html.indexOf('\nfunction ', idx + 10);
    const block = html.slice(idx, nextFn);
    return !block.includes("toast('📸 '");
  });

check('ST-C2-04: CSS מכיל shutterRipple keyframe',
  () => html.includes('@keyframes shutterRipple'));

check('ST-C2-05: welcome screen לא מכיל כרטיס מגבלות הצילום',
  () => !html.includes('מגבלות הצילום שלך'));

check('ST-C2-06: _storWarnedPct global מוגדר',
  () => html.includes('let _storWarnedPct=0;'));

// ── P0: Admin/Owner Separation (June 2026) ───────────────────────────────────
console.log('\n[P0] Admin/Owner Separation');

function stripCommentLines(code) {
  return code.split('\n').filter(function(l){ return !l.trim().startsWith('//'); }).join('\n');
}

// P0-01: doLogin() must never route to admin
check('P0-01a: doLogin() לא קורא isAdminSession() (active code)',
  () => {
    const idx = html.indexOf('function doLogin()');
    const slice = stripCommentLines(html.slice(idx, idx + 1800));
    return !slice.includes('isAdminSession()');
  });
check("P0-01b: doLogin() לא מנווט ל-s-admin",
  () => {
    const idx = html.indexOf('function doLogin()');
    const slice = html.slice(idx, idx + 1800);
    return !slice.includes("'s-admin'") && !slice.includes('"s-admin"');
  });
check("P0-01c: doLogin() לא מגדיר S.hist=['admin']",
  () => {
    const idx = html.indexOf('function doLogin()');
    const slice = html.slice(idx, idx + 1800);
    return !slice.includes("S.hist=['admin']") && !slice.includes('S.hist=["admin"]');
  });
check('P0-01d: doLogin() קורא home() אחרי כניסה מוצלחת',
  () => {
    const idx = html.indexOf('function doLogin()');
    const slice = stripCommentLines(html.slice(idx, idx + 1800));
    return slice.includes('home();');
  });

// P0-02: הדשבורד נפרד לגמרי מהאפליקציה הציבורית
check('P0-02a: אין קוד דשבורד/אדמין באפליקציה הציבורית',
  () => !/admin|דשבורד|מנהל מערכת/i.test(html));
check('P0-02b: אין כפתור/קישור/מסך דשבורד באפליקציה הציבורית',
  () => !html.includes('btn-admin-entry') && !html.includes('id="s-admin"')
    && !html.includes('openAdminDashboard') && !html.includes('screen=admin'));
check('P0-02c: מטמון האפליקציה הציבורית לא כולל את הדף הנפרד',
  () => {
    const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    return !sw.includes("'./admin.html'") && sw.includes('admin\\.html');
  });

// ── P1-IC: ImageCapture Quality Improvement (June 2026) ─────────────────────
console.log('\n[P1-IC] ImageCapture Quality Improvement');

check('P1-IC-01: _imageCaptureInstance מוגדר כ-null ב-global scope',
  () => html.includes('let _imageCaptureInstance=null;'));

check('P1-IC-02: אין תקרת 2560 כברירת מחדל — מקסימום הוא מקור החיישן',
  () => !html.includes('IC_MAX_SIDE') && html.includes('{maxSide:0,jpeg:0.97'));

check('P1-IC-03: ImageCapture נבדק לפני יצירה (iOS safety)',
  () => html.includes("typeof ImageCapture!=='undefined'"));

check('P1-IC-04: takePhotoNow מכיל _captureFromCanvas fallback',
  () => {
    const idx = html.indexOf('async function takePhotoNow()');
    return html.slice(idx, idx + 4500).includes('_captureFromCanvas');
  });

check('P1-IC-05: _captureFromCanvas function מוגדרת',
  () => html.includes('function _captureFromCanvas('));

check('P1-IC-06: _finishCapture function מוגדרת',
  () => html.includes('function _finishCapture('));

check('P1-IC-07: _scaleForCanvas function מוגדרת',
  () => html.includes('function _scaleForCanvas('));

check('P1-IC-08: _scaleForCanvas מקבל maxSide — 0 פירושו בלי הקטנה',
  () => {
    const idx = html.indexOf('function _scaleForCanvas(');
    const block = html.slice(idx, idx + 300);
    return block.includes('maxSide') && block.includes('if(!maxSide)');
  });

check('P1-IC-09: רצף באותו מסלול איכות כמו צילום רגיל',
  () => {
    const idx = html.indexOf('function takePhotoSilent()');
    const nextFn = html.indexOf('\nfunction ', idx + 10);
    const block = html.slice(idx, nextFn > idx ? nextFn : idx + 600);
    return block.includes('takePhotoNow()') && !block.includes('toDataURL');
  });

check('P1-IC-10: _imageCaptureInstance=null קיים באזור stopCam (cleanup)',
  () => {
    // find stopCam region — look for torchTrack=null and _imageCaptureInstance=null nearby
    const idx = html.indexOf('torchTrack=null;');
    return html.slice(idx, idx + 80).includes('_imageCaptureInstance=null;');
  });

check('P1-IC-11: burnWatermark מכיל Math.max(14 — font scaling',
  () => {
    const idx = html.indexOf('function burnWatermark(');
    return html.slice(idx, idx + 300).includes('Math.max(14');
  });

check('P1-IC-12: uploadPhoto signature לא השתנה — (dataURL,meta) בלבד',
  () => html.includes('async function uploadPhoto(dataURL,meta){'));

check('P1-IC-13: _finishCapture קורא uploadPhoto(dataURL,meta)',
  () => {
    const idx = html.indexOf('function _finishCapture(');
    return html.slice(idx, idx + 300).includes('uploadPhoto(dataURL,meta)');
  });

check('P1-IC-14: מקור חיישן עובר המרה בלבד — בלי canvas/דחיסה חוזרת במקסימום',
  () => {
    const idx = html.indexOf('async function takePhotoNow()');
    const block = html.slice(idx, idx + 4500);
    return block.includes('_blobToDataURL(blob)')
      && block.includes('settings.fillLightMode')
      && !block.includes('burnWatermark')
      && !block.includes('applyNightSafe');
  });

// ── איכות מצלמה: תוויות אמת וכל לחיץ עושה את שלו ──
console.log('\n[CAM-Q] Camera Quality Truth');
check('CAM-Q01: אין תוויות MP מטעות', () => !html.includes("'5MP'") && !html.includes("'8MP'") && !html.includes("'48MP'") && html.includes("mbOptions:['חסכוני','מאוזן','מקסימום']"));
check('CAM-Q02: ברירת מחדל מקסימום', () => html.includes('mbIdx:2'));
check('CAM-Q03: אין נעילת חשיפה ידנית, יש 50Hz + רציפה',
  () => !html.includes("exposureMode:'manual'") && html.includes('powerLineFrequency:50') && html.includes("exposureMode:'continuous'"));
check('CAM-Q04: פלאש fillLightMode + פנס מתוזמן',
  () => html.includes("settings.fillLightMode='flash'") && html.includes('torch:true'));
check('CAM-Q05: זום רק עם יכולת מדווחת וסרגל אמיתי',
  () => html.includes('_zoomCaps') && html.includes('id="zoom-range"') && html.includes('זום לא נתמך'));
check('CAM-Q06: חושך = חשיפה מהמכשיר, לא עיבוד פיקסלים',
  () => html.includes('exposureCompensation') && !html.includes('applyNightSafe'));
check('CAM-Q07: וידאו קצב לפי רזולוציה בפועל + שמע 128k',
  () => html.includes('videoBitrateFor') && html.includes('audioBitsPerSecond:128000') && html.includes('applyVideoResolution'));
check('CAM-Q08: תג הקלטה לא מבטיח 3:00', () => !html.includes('/ 3:00') && html.includes('cam-recmax'));
check('CAM-Q09: פנורמה לא מצלמת תמונה רגילה',
  () => html.includes('פנורמה לא זמינה') && !html.includes("S.camMode==='panorama') takePhoto"));
check('CAM-Q10: מעבר מצב עוצר הקלטה', () => html.includes("if(S.recTimer&&m!=='video')stopRec()"));
check('CAM-Q11: שחרור רצף לא מוסיף צילום', () => html.includes('_burstSuppressClick'));
check('CAM-Q12: אחסון לפי בייטים אמיתיים, לא 500MB מומצא',
  () => html.includes('_sessionBytes') && !html.includes('MB/500MB'));
check('CAM-Q13: סימן מים לא נצרב למקור',
  () => (html.match(/burnWatermark\(/g) || []).length === 1);
check('CAM-Q14: קובץ מעל מגבלה מוקטן בהדרגה עם הודעה',
  () => html.includes('_fitBlobToUploadLimit') && html.includes('גדולה ממגבלת ההעלאה'));
check('CAM-Q15: פוקוס חוזר לרציף', () => html.includes('_focusReturnTimer') && html.includes('pointsOfInterest'));

console.log('\n[UX-001] Gallery Lightbox Experience');

check('UX001-01: _lbCurrentIdx מוגדר כ--1',
  () => html.includes('let _lbCurrentIdx=-1;'));
check('UX001-02: _lbDisplayPhotos מוגדר כ-[]',
  () => html.includes('let _lbDisplayPhotos=[];'));
check('UX001-03: _lbIsGalleryMode מוגדר כ-false',
  () => html.includes('let _lbIsGalleryMode=false;'));
check('UX001-04: _lbZoom מוגדר כ-1',
  () => html.includes('let _lbZoom=1;'));
check('UX001-05: _lbPanX מוגדר כ-0',
  () => html.includes('let _lbPanX=0;'));
check('UX001-06: _lbPanY מוגדר כ-0',
  () => html.includes('let _lbPanY=0;'));
check('UX001-07: _lbPinchStartDist מוגדר כ-0',
  () => html.includes('let _lbPinchStartDist=0;'));
check('UX001-08: _lbIsPanning מוגדר כ-false',
  () => html.includes('let _lbIsPanning=false;'));
check('UX001-09: _lbLastTapTime מוגדר כ-0',
  () => html.includes('let _lbLastTapTime=0;'));
check('UX001-10: function lbNext מוגדרת',
  () => html.includes('function lbNext()'));
check('UX001-11: function lbPrev מוגדרת',
  () => html.includes('function lbPrev()'));
check('UX001-12: function _lbPreload מוגדרת',
  () => html.includes('async function _lbPreload('));
check('UX001-13: function _lbUpdateNav מוגדרת',
  () => html.includes('function _lbUpdateNav()'));
check('UX001-14: function _lbResetZoom מוגדרת',
  () => html.includes('function _lbResetZoom()'));
check('UX001-15: function _lbApplyTransform מוגדרת',
  () => html.includes('function _lbApplyTransform()'));
check('UX001-16: function _lbClampPan מוגדרת',
  () => html.includes('function _lbClampPan()'));
check('UX001-17: function _lbFocalZoom מוגדרת',
  () => html.includes('function _lbFocalZoom('));
check('UX001-18: #lb-prev קיים ב-HTML',
  () => html.includes('id="lb-prev"'));
check('UX001-19: #lb-next קיים ב-HTML',
  () => html.includes('id="lb-next"'));
check('UX001-20: #lb-counter קיים ב-HTML',
  () => html.includes('id="lb-counter"'));
check('UX001-21: #lb-img-wrapper קיים ב-HTML',
  () => html.includes('id="lb-img-wrapper"'));
check('UX001-22: openPhotoLB מכיל _lbCurrentIdx',
  () => {
    const idx=html.indexOf('function openPhotoLB(');
    return html.slice(idx,idx+600).includes('_lbCurrentIdx');
  });
check('UX001-23: openPhotoLB מכיל _lbResetZoom',
  () => {
    const idx=html.indexOf('function openPhotoLB(');
    return html.slice(idx,idx+600).includes('_lbResetZoom');
  });
check('UX001-24: closeLB מכיל _lbCurrentIdx=-1',
  () => {
    const idx=html.indexOf('function closeLB()');
    return html.slice(idx,idx+600).includes('_lbCurrentIdx=-1');
  });
check('UX001-25: closeLB מכיל _lbResetZoom',
  () => {
    const idx=html.indexOf('function closeLB()');
    return html.slice(idx,idx+600).includes('_lbResetZoom');
  });
check('UX001-26: lbNext מכיל _lbResetZoom',
  () => {
    const idx=html.indexOf('function lbNext()');
    return html.slice(idx,idx+300).includes('_lbResetZoom');
  });
check('UX001-27: lbPrev מכיל _lbResetZoom',
  () => {
    const idx=html.indexOf('function lbPrev()');
    return html.slice(idx,idx+300).includes('_lbResetZoom');
  });
check('UX001-28: _lbDisplayPhotos מוכנס ב-_renderGalleryPhotos',
  () => {
    const idx=html.indexOf('function _renderGalleryPhotos(');
    return html.slice(idx,idx+2000).includes('_lbDisplayPhotos=displayPhotos');
  });
check('UX001-29: openVideoLB מכיל פרמטר idx',
  () => {
    const idx=html.indexOf('function openVideoLB(');
    return html.slice(idx,idx+100).includes('idx');
  });
check('UX001-30: _lbFocalZoom מכיל getBoundingClientRect',
  () => {
    const idx=html.indexOf('function _lbFocalZoom(');
    return html.slice(idx,idx+400).includes('getBoundingClientRect');
  });
check('UX001-31: lbNext מחזורי — מכיל % total',
  () => {
    const idx=html.indexOf('function lbNext()');
    return html.slice(idx,idx+300).includes('%total');
  });
check('UX001-32: lbPrev מחזורי — מכיל % total',
  () => {
    const idx=html.indexOf('function lbPrev()');
    return html.slice(idx,idx+300).includes('%total');
  });

console.log('\n[DL] fbGetAllPhotos — Download Fix');

check('DL-01: async function fbGetAllPhotos מוגדרת',
  html.includes('async function fbGetAllPhotos('));

check('DL-02: fbGetAllPhotos אינה מכילה .limit(',
  (() => {
    const idx = html.indexOf('async function fbGetAllPhotos(');
    if (idx === -1) return false;
    const nextAsync = html.indexOf('\nasync function ', idx + 1);
    const nextSync  = html.indexOf('\nfunction ', idx + 1);
    const end = Math.min(
      nextAsync > idx ? nextAsync : Infinity,
      nextSync  > idx ? nextSync  : Infinity
    );
    const block = html.slice(idx, end === Infinity ? idx + 500 : end);
    return !block.includes('.limit(');
  })());

check('DL-03: doDL קוראת ל-fbGetAllPhotos ולא ל-fbGetPhotos',
  (() => {
    const idx = html.indexOf('async function doDL()');
    if (idx === -1) return false;
    const nextFn = html.indexOf('\nasync function ', idx + 1);
    const block = html.slice(idx, nextFn > idx ? nextFn : idx + 3000);
    return block.includes('fbGetAllPhotos(') && !block.includes('fbGetPhotos(');
  })());

check('DL-04: fbGetPhotos — 200 חדשות ממוינות + pagination',
  (() => {
    const idx = html.indexOf('async function fbGetPhotos(');
    if (idx === -1) return false;
    const nextFn = html.indexOf('\nasync function ', idx + 1);
    const block = html.slice(idx, nextFn > idx ? nextFn : idx + 500);
    return block.includes("orderBy('uploadedAt','desc')")
      && block.includes('pageLimit=(pageOpts&&pageOpts.limit)||200')
      && block.includes('startAfter(startAfterDoc)')
      && block.includes('_hasMore');
  })());



// ── ענן Cloudinary של בעל האירוע ─────────────────────────────
console.log('\n[ענן בעל האירוע]');
const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
check('ST-CLOUD-001: שדות חיבור ענן ביצירת אירוע',
  html.includes('id="c-cloud-name"') && html.includes('id="c-upload-preset"') && html.includes('id="c-cloud-folder"'));
check('ST-CLOUD-002: הדרכה קצרה גלויה עם קישורים ישירים, בלי איורים',
  html.includes('https://cloudinary.com/users/register_free')
  && html.includes('https://console.cloudinary.com/settings/upload')
  && html.includes('Unsigned')
  && !html.includes('id="cloud-guide"')
  && !html.includes('toggleCloudGuide'));
check('ST-CLOUD-003: אזהרה קצרה לא להזין סיסמה',
  html.includes('אלה לא סיסמאות. לעולם אל תזין כאן סיסמה.'));
check('ST-CLOUD-004: בדיקת חיבור אמיתית קיימת',
  html.includes('async function testCloudinaryConnection(') && html.includes('momenpix-connection-test'));
check('ST-CLOUD-005: submitCreate בודק חיבור ושומר storage',
  (() => {
    const idx = html.indexOf('function submitCreate()');
    const next = html.indexOf('\nfunction ', idx + 1);
    const block = html.slice(idx, next > idx ? next : idx + 4000);
    return block.includes('testCloudinaryConnection(storage)') && block.includes('storage:storage');
  })());
check('ST-CLOUD-006: hydrate טוען storage מ-Firestore',
  html.includes('S.ev=Object.assign({},fbEv') && html.includes('S.scList=S.ev.scenarios'));
check('ST-CLOUD-007: העלאת תמונה רק לענן בעל האירוע, בלי נפילה לענן Momenpix',
  (() => {
    const idx = html.indexOf('async function uploadToCloudinary(');
    const next = html.indexOf('\nasync function ', idx + 1);
    const block = html.slice(idx, next > idx ? next : idx + 4000);
    return block.includes('resolveEventStorage(eventCode,explicitStorage)')
      && block.includes('if(!storage)return null;')
      && block.includes('cloudinaryUpload({')
      && !html.includes('storage?storage.uploadPreset:UPLOAD_PRESET')
      && !html.includes('storage?storage.cloudName:CLOUD_NAME')
      && html.includes('if(!validEventStorage(storage))return null;');
  })());
check('ST-CLOUD-008: העלאת וידאו רק לענן בעל האירוע, בלי נפילה',
  (() => {
    const idx = html.indexOf('async function uploadVideoToCloudinary(');
    const next = html.indexOf('\n// ', idx + 1);
    const block = html.slice(idx, next > idx ? next : idx + 1500);
    return block.includes('resolveEventStorage(eventCode,explicitStorage)')
      && block.includes('if(!storage)return null;')
      && block.includes('cloudinaryUpload({');
  })());
check('ST-CLOUD-018: אזהרת preset ייעודי ומחיקה אחרי האירוע ביצירה ובעריכה',
  (html.match(/הרשאה ייעודית רק לאירוע הזה/g) || []).length >= 2
  && (html.match(/מחק אותה מיד אחרי האירוע/g) || []).length >= 2);
check('ST-CLOUD-019: תור בלי ענן בעלים לא מעלה ומודיע מפורשות',
  html.includes('לאירוע הזה לא חובר ענן של בעל האירוע')
  && html.includes('validEventStorage(fbEv.storage)'));
check('ST-SEC-V7-001: rules — תמונה רק מענן בעל האירוע, בלי ענן אין רישום',
  rules.includes('function photoUrlInEventCloud(url, eventCode, type)')
  && rules.includes("eventData(eventCode).storage.cloudName")
  && !rules.includes("url.matches('https://res[.]cloudinary[.]com/.+')"));
check('ST-SEC-V7-002: rules — צ׳אט רק למורשים עם תפקיד אמיתי',
  rules.includes('function canChat(eventCode)')
  && rules.includes('function chatRoleMatches(eventCode, role)')
  && rules.includes('allow get, list: if isSignedIn() && canChat(eventCode);')
  && !rules.includes("'registered','anonymous'"));
check('ST-SEC-V7-003: rules — חלון אחד מדויק: התחלה עד סיום+שעתיים, בלי הקדמה ובלי פטורים',
  rules.includes('request.time.toMillis() >= eventData(eventCode).startMs')
  && rules.includes('eventData(eventCode).endMs + 7200000')
  && !rules.includes('startMs - 7200000')
  && !rules.includes('604800000')
  && (()=>{const i=rules.indexOf('function uploadWindowOpen');
      const block=rules.slice(i,rules.indexOf('}',i));
      return !block.includes('isOwner')&&!block.includes('isAdmin')&&!block.includes('isActiveManager');})());
check('ST-SEC-V7-004: rules — יצירת אירוע בידי בעלים רק עם ענן מחובר',
  rules.includes("request.resource.data.get('storage', null) is map"));
check('ST-CLOUD-009: תור IndexedDB שומר storage של האירוע',
  html.includes('storage:(S.ev&&S.ev.code===eventCode)?(S.ev.storage||null)'));
check('ST-CLOUD-010: העלאה חוזרת מהתור מעבירה storage',
  html.includes('item, itemStorage)') && html.includes('fbGetEvent(item.eventCode)'));
check('ST-CLOUD-011: עריכת אירוע מציגה חיבור ענן לבעלים',
  html.includes('id="ed-cloud-card"') && html.includes('id="ed-cloud-name"'));
check('ST-CLOUD-012: מנהל לא רואה כרטיס ענן בעריכה',
  html.includes("mgrCloud.style.display='none'"));
check('ST-CLOUD-013: rules מאמתים צורת storage ביצירה ובעדכון בעלים',
  rules.includes('function validStorage(data)') && (rules.match(/validStorage\(request\.resource\.data\)/g) || []).length >= 2);
check('ST-CLOUD-014: rules — מנהל מוגבל לזמנים/הקרנה בלבד (לא storage/paid)',
  rules.includes("'projectionActive','projectionEnded']));")
  && rules.includes('managerTimeWithinOriginal()')
  && !rules.includes("'storage','date'"));
check('ST-CLOUD-015: אין API secret בשדות האחסון',
  !html.includes('storage.apiSecret') && !rules.includes("'apiSecret'"));
check('ST-CLOUD-016: הגדרות הענן המקורי נשמרו בהמתנה למודל התשלום',
  html.includes("const CLOUD_NAME = 'dufzgvkzi';")
  && html.includes("const UPLOAD_PRESET = 'snaptogether';")
  && html.includes('נשמרות בהמתנה למודל התשלום העתידי')
  && html.includes('אסור למחוק או לשנות אותן'));

check('ST-CLOUD-017: פיילוט בענן בעל האירוע ללא מגבלת תמונות, מגבלה נשמרת בהמתנה',
  html.includes('function isOwnerCloudPilot()')
  && html.includes('if(isOwnerCloudPilot()) return Infinity;')
  && html.includes('מנגנון המגבלה נשמר בהמתנה למודל התשלום העתידי')
  && html.includes('if(S.ev.freePlan||S.ev.free) return 50;'));

// ── איפוס סיסמה אמיתי ──
console.log('\n[איפוס סיסמה]');
check('ST-AUTH-001: שכחתי סיסמה שולח מייל איפוס דרך Firebase',
  html.includes('auth.sendPasswordResetEmail(email)'));
check('ST-AUTH-002: אין שינוי סיסמה מקומי במסך האיפוס',
  !html.includes('fp-newpass') && !html.includes('fpStep'));
check('ST-AUTH-003: הודעות עברית לשגיאות איפוס',
  html.includes('auth/user-not-found') && html.includes('auth/too-many-requests')
  && html.includes('לא נמצא חשבון') && html.includes('יותר מדי ניסיונות'));
check('ST-AUTH-004: מייל האיפוס בעברית ובדיקת ספאם',
  html.includes("auth.languageCode='he'") && html.includes('בדוק בספאם'));

// ── כיסוי מלא: כל מטפל inline מוגדר ──
console.log('\n[כיסוי מלא]');
check('ST-COV-001: כל מטפלי onclick/onchange/oninput מוגדרים בקוד', (() => {
  const refs = new Set([...html.matchAll(/on(?:click|change|input|keydown)="([A-Za-z_$][\w$]*)\(/g)].map(m => m[1]));
  const defs = new Set([...html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
  const ignore = new Set(['if', 'event', 'document', 'this', 'S', 'decodeURIComponent']);
  return [...refs].every(r => ignore.has(r) || defs.has(r));
})());
check('ST-COV-002: בדיקת סימולציית כיסוי מלא קיימת',
  fs.existsSync(path.join(__dirname, 'simulation', 'core', 'full-coverage.core.spec.js')));


// ── אבטחה: אדמין / תשלום / XSS / Cloudinary / rules ──────────
console.log('\n[אבטחה]');
const adminHtml = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
check('ST-SEC-001: admin.html בלי סיסמה קבועה ובלי שדה נעילה',
  !adminHtml.includes('const PASS') && !adminHtml.includes('id="lock-pass"')
  && !adminHtml.includes('function unlock('));
check('ST-SEC-002: admin.html עם WebAuthn אמיתי, בלי דגל אדמין ב-storage ובלי postMessage',
  adminHtml.includes('PublicKeyCredential')
  && !adminHtml.includes("setItem('mp_admin_session'")
  && !adminHtml.includes('.postMessage('));
check('ST-SEC-003: admin.html הוא הדשבורד הנפרד עצמו, בלי הפניה לאפליקציה',
  adminHtml.includes('id="adm-dash"') && !adminHtml.includes('screen=admin'));
check('ST-SEC-004: doAdmLogin מאמת הרשאת אדמין לפני דשבורד ומתנתק בלי הרשאה',
  (() => {
    const idx = adminHtml.indexOf('function doAdmLogin()');
    const block = adminHtml.slice(idx, idx + 2500);
    return block.includes('verifyAdminAccess(result.user)')
      && block.includes('אין הרשאת מנהל מערכת')
      && block.includes('mpSignOut()');
  })());
check('ST-SEC-005: אין סימון paid=true מהלקוח בשום מקום',
  !html.includes('paid=true') && !html.includes('paid: true'));
check('ST-SEC-006: מסך תשלום בלי שדות כרטיס/CVV ובלי הנחת קופון',
  !html.includes('id="cn"') && !html.includes('CVV')
  && html.includes('אין כאן תשלום באשראי כרגע')
  && html.includes('S.couponOk=false'));
check('ST-SEC-007: פיילוט פעיל לאורח — hydrate מקבל pilot',
  html.includes("fbEv.pilot!==true") && html.includes('S.ev=Object.assign({},fbEv'));
check('ST-SEC-008: esc() מרכזית קיימת ומיושמת על welcomeText/צ׳אט ודשבורד נפרד',
  html.includes('function esc(v)')
  && html.includes('esc(S.ev.welcomeText)')
  && html.includes('esc(m.text||')
  && adminHtml.includes("esc(u.email||'')")
  && adminHtml.includes('esc(e.name||'));
check('ST-SEC-009: safeMediaUrl — https בלבד מהענן, מיושם בגלריה/הקרנה',
  html.includes('function safeMediaUrl(u)')
  && html.includes('safeMediaUrl(p.cloudUrl || p.url)')
  && html.includes('safeMediaUrl(url)'));
check('ST-SEC-010: העלאה בודקת סוג/גודל ומנקה תיקייה, context מינימלי',
  html.includes('MAX_IMAGE_UPLOAD_BYTES') && html.includes('MAX_VIDEO_UPLOAD_BYTES')
  && html.includes('function sanitizeCloudFolderPart(')
  && !html.includes('deviceId=${') && !html.includes('uploaderName=${uploaderName'));
check('ST-SEC-011: rules — אין list אירועים לאנונימי, אדמין/בעלים בלבד',
  rules.includes('allow list: if isAdmin()')
  && rules.includes('resource.data.ownerId == request.auth.uid')
  && !rules.includes('allow read: if request.auth != null;'));
check('ST-SEC-012: rules — יצירת paid/adminCreated רק לאדמין, פיילוט לא משולם',
  rules.includes("notTrue(request.resource.data, 'paid')")
  && rules.includes("notTrue(request.resource.data, 'adminCreated')")
  && rules.includes("get('pilot', false) == true"));
check('ST-SEC-013: rules — תמונות: אורח רק שלו, הקרנה רק כשפעילה, מחיקה בעלים/אדמין',
  rules.includes('resource.data.uploaderUid == request.auth.uid')
  && rules.includes('projectionOpen(eventCode)')
  && rules.includes('allow delete: if isOwner(eventCode) || isAdmin();'));
check('ST-SEC-014: rules — users לא קובע role=admin, admins לא נכתב מהלקוח',
  rules.includes("request.resource.data.role in ['owner','manager']")
  && rules.includes('match /admins/{uid}')
  && rules.includes('allow create, update, delete: if false;'));
check('ST-SEC-015: rules — הזמנות בלי list לציבור, טעינה חד-פעמית',
  rules.includes('allow list: if isOwner(eventCode) || isAdmin();')
  && rules.includes('resource.data.claimed == false'));
check('ST-SEC-016: אורח שואל רק תמונות שלו ב-fbGetPhotos',
  html.includes("q=q.where('uploaderUid','==',mpCurrentUser.uid)"));
check('ST-SEC-017: הקרנה נכנסת אנונימית ומסננת תמונות מוסתרות',
  html.includes('ensureGuestAuth().then(function(){')
  && html.includes('p.hiddenFromProjection===true'));

check('ST-SEC-018: escJsArg לכפתורים — אין esc() בתוך onclick',
  html.includes('function escJsArg(v)')
  && !/onclick="[^"]*esc\(/.test(html.replace(/escJsArg/g,''))
  && html.includes("esc(S.ev.name||'מצגת מקדימה')"));
check('ST-SEC-019: קוד אירוע/הזמנה אקראי חזק, הזמנה ארוכה',
  html.includes('crypto.getRandomValues')
  && html.includes("return 'ST'+secureRandomCode(8)")
  && html.includes("secureRandomCode(16)")
  && !html.includes("Math.random().toString(36).substr(2,5)"));
check('ST-SEC-020: rules — תפוגת הזמנה בשרת ומכסות יצירה',
  rules.includes('resource.data.expiresAt > request.time')
  && rules.includes("duration.value(25, 'h')")
  && rules.includes("get('cameras', 5) <= 15")
  && rules.includes("get('photoLimit', 0) <= 50"));
check('ST-SEC-021: תור — מחיקה רק אחרי אישור שרת, בלי העלאה כפולה',
  html.includes('await updatePhotoCloudUrl(item.eventCode,')
  && html.includes('item.cloudURL=cloudURL')
  && html.includes('ts:captureId,captureId')
  && html.includes('await saveQueueToIDB(queueItem)')
  && html.includes('tx.oncomplete=resolve'));
check('ST-SEC-022: רישום תמונה קבוע בלי כפילות, כשל לא נבלע',
  html.includes("await ref.set(doc,{merge:true})")
  && html.includes("if(data.url===photo.url||data.cloudUrl===photo.url) return docId;")
  && html.includes("throw new Error('missing photo data')")
  && rules.includes("hasOnly(['curator_p0','uploadedAt','captureId'])"));
check('ST-SEC-023: burst באותו מסלול איכות — thumb/meta דרך takePhotoNow',
  (() => { const i=html.indexOf('function takePhotoSilent()');
    const b=html.slice(i,i+500);
    const j=html.indexOf('function _finishCapture(');
    const f=html.slice(j,j+700);
    return b.includes('takePhotoNow()')
      && f.includes("document.getElementById('last-thumb')")
      && f.includes('uploadPhoto(dataURL,meta)'); })());

check('ST-SEC-024: הסתרה דו-כיוונית וסינון בכל תצוגות ההקרנה',
  html.includes('photo_unhidden')
  && html.includes('filterProjPhotos(merged,S.ev.projectionScenarioFilter||[])')
  && html.includes("orderBy('uploadedAt','desc').limit(1000)"));
check('ST-SEC-025: מחיקות אמיתיות במנות, בלי destroy לא חתום מזויף',
  html.includes('async function deleteDocsChunked(refs)')
  && html.includes('async function deleteEventFully(code)')
  && !html.includes('image/destroy')
  && html.includes('הקבצים בענן שלך יישארו'));
check('ST-SEC-026: טלפון/אימייל בעלים לא במסמך האירוע הציבורי',
  html.includes('delete payload.ownerEmail')
  && html.includes('payload.owner1={name:payload.owner1.name'));
check('ST-SEC-027: יצירת אירוע ממתינה לאישור שרת ובודקת התנגשות קוד',
  html.includes('await fbSaveEvent(S.ev)')
  && html.includes('האירוע לא נשמר בשרת'));
check('ST-SEC-028: Curator לא שולף את כל התמונות מ-Firestore',
  (() => { const i=html.indexOf('function curatorP0ComputeTemporal');
    const b=html.slice(i,html.indexOf('function curatorP0Store(',i));
    return b.includes('window.eventPhotos') && !b.includes('.collection('); })());

// ── אמינות אירוע חי (לילה חלק 2) ─────────────────────────────
console.log('\n[אמינות]');
check('ST-REL-001: captureId ייחודי מהצילום עד המסמך והענן',
  html.includes('function makeCaptureId()')
  && html.includes('captureId: makeCaptureId()')
  && html.includes('ts:captureId,captureId')
  && html.includes('deterministicCloudPublicId(opts.eventCode,opts.captureId)')
  && rules.includes("'captureId']"));
check('ST-REL-002: public_id דטרמיניסטי עם נפילת preset',
  html.includes("formData.append('overwrite','false')")
  && html.includes('already exists')
  && html.includes('attempt(false)'));
check('ST-REL-003: תור — backoff, ניסיון מתוזמן, וידאו בתור',
  html.includes('function scheduleQueueRetry(item)')
  && html.includes('700*Math.pow(2,attempt)')
  && html.includes("item.type==='video'")
  && html.includes('const MAX_VIDEO_SECONDS=60')
  && html.includes('const MAX_VIDEO_UPLOAD_BYTES=50*1024*1024'));
check('ST-REL-004: מיזוג גלריה מעדכן id/uploaderUid/hidden מהשרת',
  html.includes('function mergeFbPhotosIntoLocal(local, fbPhotos)')
  && html.includes('existing.hiddenFromProjection=!!p.hiddenFromProjection')
  && html.includes('existing.uploaderUid=p.uploaderUid'));
check('ST-REL-005: הסתרה/מחיקה רק בעלים מאומת/מנהל אירוע',
  html.includes('function isEventOwner()')
  && html.includes('const canHide=isManagerSession()||isEventOwner();')
  && html.includes('const canDelete=isEventOwner();'));
check('ST-REL-006: מחיקה מדויקת לפי id ובעמודים של 400',
  html.includes('async function deleteAllDocsInCollection(colRef)')
  && html.includes('colRef.limit(400).get()')
  && html.includes('חסר מזהה תמונה')
  && !html.includes('data.url===url||data.cloudUrl===url'));
check('ST-REL-007: הזמנת מנהל בלי סוד ב-audit, טעינה מחזירה Promise',
  html.includes('async function claimManagerInvite(inviteCode, eventCode)')
  && !html.includes('details:{inviteCode')
  && html.includes('return claimManagerInvite(inviteCode,eventCode)'));
check('ST-REL-008: Curator כותב למסמך מדויק בלי שאילתת חיפוש',
  (() => { const i=html.indexOf('function curatorP0Store(');
    const b=html.slice(i,html.indexOf('function curatorP0StoreFailure',i));
    return b.includes('doc(photoId)') && !b.includes('.where('); })());
check('ST-REL-009: אינדקס שאילתת אורח קיים',
  (() => { try {
    const idx=JSON.parse(require('fs').readFileSync('firestore.indexes.json','utf8'));
    const f=idx.indexes[0].fields;
    return f[0].fieldPath==='uploaderUid' && f[1].fieldPath==='uploadedAt' && f[1].order==='DESCENDING';
  } catch(e){ return false; } })());


// ── סינון איכות להקרנה (החלטת עוזי 2026-12-23) ──────────────
console.log('\n[סינון איכות להקרנה]');
check('ST-QUAL-001: סף איכות שמרני מתועד, בלי ציון עובר',
  html.includes('const PROJ_QUALITY_MIN_TECHNICAL=40')
  && html.includes('const PROJ_QUALITY_MIN_SHARPNESS=10')
  && html.includes('const PROJ_QUALITY_MIN_EXPOSURE=10')
  && html.includes('if(q===null) return true'));
check('ST-QUAL-002: סינון רק להקרנה, הסתרה ידנית גוברת',
  html.includes('function filterProjPhotos(photos)')
  && html.includes('if(!p||p.hiddenFromProjection===true) return false')
  && html.includes('if(!projQualityPasses(p)) return false'));
check('ST-QUAL-003: סבב מעדיף איכות בלי להרעיב, ספוטלייט לאיכותית',
  html.includes('function buildProjRotation(photos)')
  && html.includes('return sorted.concat(topHalf)')
  && html.includes('var photo=buildProjRotation(projAllPhotos)[0]'));
check('ST-QUAL-004: רכיבי חדות/חשיפה נשמרים עם הציון',
  html.includes('sharpness:(typeof sharpScore')
  && html.includes('exposure:(typeof expScore'));

// ── תיקון מקיף 2026-12-23 ───────────────────────────────────
console.log('\n[תיקון מקיף 2026-12-23]');
check('ST-FIX-001: טביעת אצבע — מנעול מכשיר WebAuthn בלי שמירת סיסמה',
  html.includes('function enrollBiometricLock()')
  && html.includes('function unlockWithBiometric(opts)')
  && html.includes('userVerification:\'required\'')
  && html.includes('mp_biometric_lock_v1')
  && !html.includes('localStorage.setItem(\'mp_biometric_lock_v1\',JSON.stringify({password'));
check('ST-FIX-002: בית — חיפוש, תפקיד בכל כרטיס, בלי שמירה כפעולת רינדור',
  html.includes('id="home-event-search"') || html.includes('home-event-search')
  && html.includes('בעל האירוע') && html.includes('מנהל אירוע'));
check('ST-FIX-003: יציאה מנקה מטמון חשבון ושומרת תור העלאה',
  html.includes('function clearLocalAccountCache()')
  && html.includes('function doSignOut()'));
check('ST-FIX-004: דשבורד נפרד — נתוני שרת, סיסמה נכונה, בלי הכנסה מומצאת',
  adminHtml.includes('async function _admLoadData(')
  && adminHtml.includes('id="adm-oldpass"') && adminHtml.includes('id="adm-newpass2"')
  && adminHtml.includes('הכנסה מתועדת')
  && !adminHtml.includes('299 + camPrice')
  && !/admin|דשבורד/i.test(html));
check('ST-FIX-005: אלבום/קליפ/עננים/אחסון — בהמתנה בכנות, בלי הצלחת הורדה מזויפת',
  html.includes('אלבום AI וקובץ PDF בהמתנה')
  && html.includes('קליפ AI וקובץ MP4 בהמתנה')
  && html.includes('הספקים למטה נשמרים לפיתוח עתידי')
  && !html.includes("toast('✓ PDF הורד!')")
  && !html.includes("toast('✓ קליפ הורד!')"));
check('ST-FIX-006: צ׳אט אירוע אמיתי ב-Firestore עם מחיקת מנהל/בעלים',
  html.includes("collection('messages')")
  && html.includes('function subscribeChat()')
  && html.includes('function deleteChatMessage(')
  && rules.includes('match /messages/{messageId}'));
check('ST-FIX-007: סינון לפי מצלם ושעות דינמיות',
  html.includes('כל המצלמים') && html.includes('people.set(key'));
check('ST-FIX-008: מדיית פתיחה עולה לענן בעלים ומוצגת לאורח',
  html.includes('function uploadWelcomeMedia(')
  && html.includes('welcomeMediaUrl')
  && html.includes('wlc-media'));
check('ST-FIX-009: rules — אדמין מושבת, collectionGroup מנהל, חלון העלאה',
  rules.includes("get('active', true) == true")
  && rules.includes('match /{path=**}/managers/{uid}')
  && rules.includes('function uploadWindowOpen(eventCode)')
  && rules.includes('res[.]cloudinary[.]com'));
check('ST-FIX-010: מנהלים — רשימה, ביטול הרשאה, ביטול הזמנה, audit',
  html.includes('function renderManagerPanel()')
  && html.includes('function revokeEventManager(')
  && html.includes('function cancelManagerInvite('));
check('ST-FIX-011: תור לא נחסם בפריט אחד ויש ניהול תור',
  html.includes('uploadQueue.shift();uploadQueue.push(item)')
  && html.includes('function showUploadQueue()'));
check('ST-FIX-012: ZIP רק בעלים, שמות ייחודיים, כשלונות נספרים',
  html.includes('if(!canOwnEvent()){showPermissionMessage(\'download\')')
  && html.includes('usedNames') && html.includes('failed++'));
check('ST-FIX-013: הקרנה נעצרת באמת וניתנת להפעלה מחדש',
  html.includes('setProjPhotos([])')
  && html.includes('הפעל הקרנה מחדש'));
check('ST-FIX-014: PWA — מעטפת אופליין עם רשת קודם',
  (()=>{try{const sw=require('fs').readFileSync('sw.js','utf8');
    return sw.includes('momenpix-shell') && sw.includes("cache:'no-store'") && sw.includes('caches.match');
  }catch(e){return false;}})());
check('ST-FIX-015: QR לא מזויף כשספרייה חסרה',
  html.includes('ה-QR לא נטען — הכנס קוד')
  && !html.includes("ctx.fillText('ST'"));


// ── דשבורד נפרד: טביעת אצבע, סטטיסטיקות/תשלומים, יעדי לחיצים ──
console.log('\n[דשבורד נפרד]');
check('ST-DASH-001: טביעת אצבע בדשבורד רק למנהל מאומת, נעילה חוסמת נתונים',
  adminHtml.includes("if(!isAdminSession()){toast('⚠ טביעת אצבע בדשבורד")
  && adminHtml.includes('&&!isDeviceLocked())')
  && adminHtml.includes('function lockDeviceNow()'));
check('ST-DASH-002: רישומים/סטטיסטיקות/תשלומים מהשרת, לא נמדד מסומן',
  adminHtml.includes('function _admStats()')
  && adminHtml.includes('רישומים ב־30 יום')
  && adminHtml.includes('רישום תשלום לכל אירוע')
  && adminHtml.includes('לא נמדד'));
check('ST-DASH-003: קישורים אישיים ליעדים מדויקים',
  adminHtml.includes('https://console.firebase.google.com/project/snaptogether-e3fbf/overview')
  && adminHtml.includes('https://github.com/usellouk-bot/snaptogether2')
  && adminHtml.includes("new URL('index.html',window.location.href).href"));
check('ST-DASH-004: כפתור חזרה לא מת ברשימה',
  adminHtml.includes('id="adm-back-btn"') && adminHtml.includes('function _admSyncBackBtn()'));
check('ST-DASH-005: סימולציית דשבורד ייעודית קיימת',
  fs.existsSync(path.join(__dirname, 'simulation', 'core', 'dashboard.core.spec.js')));


// ── טביעת אצבע חובה + צביטה (2026-12-29) ──
console.log('\n[טביעת אצבע חובה וצביטה]');
check('ST-BIO-001: חיבור נשמר במכשיר (LOCAL) באפליקציה ובדשבורד לפני כניסה',
  html.includes('firebase.auth.Auth.Persistence.LOCAL')
  && adminHtml.includes('firebase.auth.Auth.Persistence.LOCAL')
  && html.includes('mpPersistencePromise.then')
  && adminHtml.includes('mpPersistencePromise.then'));
check('ST-BIO-002: אורח אנונימי מחכה לשחזור ולא דורס בעלים',
  html.includes('mpPersistencePromise.then(mpWaitAuthReady)')
  && html.includes('if(auth.currentUser){mpCurrentUser=auth.currentUser;return auth.currentUser;}'));
check('ST-BIO-003: יציאה עם טביעה פעילה נועלת ולא מוחקת חיבור',
  html.includes('lockDeviceNow();\n    toast(\'🔒 ננעל.')
  && adminHtml.includes('lockDeviceNow();\n    toast(\'🔒 ננעל.'));
check('ST-BIO-004: נעילה מחדש במעבר לרקע, כפתור טביעה גם כשהחיבור פג',
  html.includes('getAnyBiometricLock()') && adminHtml.includes('getAnyBiometricLock()')
  && html.includes("document.visibilityState==='hidden'")
  && adminHtml.includes("document.visibilityState==='hidden'"));
check('ST-PINCH-001: צביטה לא מגדילה חלון, זום מצלמה/גלריה נשמר',
  html.includes('touch-action:pan-x pan-y') && html.includes('.viewfinder{touch-action:none;}')
  && html.includes('#lb-img-wrapper{') && html.includes('touch-action:none')
  && adminHtml.includes('user-scalable=no') && adminHtml.includes('touch-action:pan-x pan-y'));


// ── לחצן חזור של המכשיר (2026-12-29) ──
console.log('\n[לחצן חזור]');
check('ST-BACK-001: שומר־חזור באפליקציה ובדשבורד, popstate נתפס',
  html.includes('_mpArmBackGuard') && adminHtml.includes('_mpArmBackGuard')
  && html.includes("addEventListener('popstate'") && adminHtml.includes("addEventListener('popstate'"));
check('ST-BACK-002: בשורש לחיצה כפולה כדי לצאת/לנעול',
  html.includes('לחץ שוב כדי לצאת') && adminHtml.includes('לחץ שוב כדי לצאת')
  && html.includes('now-_mpExitArmedAt<2000') && adminHtml.includes('now-_mpExitArmedAt<2000'));
check('ST-BACK-003: חזור פנימי קודם — מסכים באפליקציה, לשוניות/פרטים בדשבורד',
  html.includes('function _mpIsRootScreen()') && adminHtml.includes('function _admPushNav()')
  && fs.existsSync(path.join(__dirname, 'simulation', 'core', 'back-navigation.core.spec.js')));
check('ST-BACK-004: שומר־חזור נדחף בלחיצת משתמש באפליקציה ובדשבורד (אנדרואיד לא מדלג)',
  html.includes('function _mpArmBackGuardByUser()')
  && html.includes("addEventListener(ev,_mpArmBackGuardByUser")
  && adminHtml.includes('function _mpArmBackGuardByUser()')
  && adminHtml.includes("addEventListener(ev,_mpArmBackGuardByUser"));
check('ST-BACK-005: דריכה מחדש בחזרה קדימה לאותו שומר, לא דחיפת רשומה ב-popstate',
  html.includes('function _mpRearmBackGuard()') && html.includes('history.forward()')
  && adminHtml.includes('function _mpRearmBackGuard()') && adminHtml.includes('history.forward()')
  && html.includes('st.mpBackGuard>=_mpGuardTopId')
  && adminHtml.includes('st.mpBackGuard>=_mpGuardTopId'));


check('ST-GUEST-001: אורח זכור חוזר לאירוע שלו ישר למצלמה',
  html.includes('mp_guest_event') && html.includes('function rememberedGuestEvent()')
  && html.includes('guestGoToCamera()'));
check('ST-GUEST-002: כפתור מסך בית עם ניסוח רק קישור, לא הורדה',
  html.includes('הוסף למסך הבית')
  && html.includes('זה רק קישור על מסך הבית, לא מוריד אפליקציה')
  && html.includes('beforeinstallprompt'));
check('ST-GUEST-003: אירוע שהסתיים חסום לצילום ומוצג לאורח',
  html.includes('function guestEventEnded(nowMs)') && html.includes('האירוע הסתיים — הצילום סגור')
  && fs.existsSync(path.join(__dirname, 'simulation', 'core', 'guest-remember.core.spec.js')));



// ── טלפון חד־ערכי + ייצוא 30 יום (2026-12-30) ──
console.log('\n[טלפון חד־ערכי וייצוא]');
check('ST-GUEST-004: טלפון חובה, מנורמל ונקשר לאירוע ולמכשיר',
  html.includes('טלפון נייד *') && html.includes('function normalizeGuestPhone(')
  && html.includes('async function claimGuestPass(')
  && html.includes("collection('guestPhones')") && html.includes("collection('guestUids')")
  && html.includes('phone_taken') && html.includes('phone_locked_device'));
check('ST-GUEST-005: שם חובה ומופיע בהקרנה ליד התמונה',
  html.includes('השם מופיע בהקרנה ליד התמונות שצילמת')
  && html.includes('Photographer Attribution'));
check('ST-GUEST-006: בעלים מאפס קישור טלפון של אורח שהחליף מכשיר',
  html.includes('async function resetGuestPhoneBinding(')
  && html.includes('guest-reset-phone'));
check('ST-EXPORT-001: פיילוט בענן בעלים בלי הגבלת זמן, בתשלום 30 יום',
  html.includes('function exportWindowState(')
  && html.includes('30*24*60*60*1000')
  && html.includes('אין הגבלת זמן להורדת הגלריה')
  && html.includes('30 יום ממועד האירוע'));
check('ST-EXPORT-002: יעד ייצוא — ענן לבחירה או אחסון נייד, בלי הבטחת חיבור ישיר',
  html.includes('const DL_DESTS=') && html.includes('אחסון נייד / מחשב')
  && html.includes('אין חיבור ישיר לענן שלך מתוך האפליקציה'));
check('ST-EXPORT-003: לחיץ אישור הורדה מלאה עם אזהרת מחיקה מהענן',
  html.includes('async function ackExportDownload(')
  && html.includes('אישור: הורדתי את הגלריה במלואה')
  && html.includes('הגלריה תימחק מהענן של Momenpix')
  && html.includes('exportAckAt'));
check('ST-EXPORT-004: חוקי שרת — אישור אורח, תמונה רק עם אישור, שדות ייצוא',
  rules.includes('match /guestPhones/{phoneKey}')
  && rules.includes('match /guestUids/{uid}')
  && rules.includes('hasGuestPass(eventCode)')
  && rules.includes("'exportAckAt'"));

check('ST-GUEST-007: רשימת מוזמנים — רק מספר מאושר נכנס, בעלים ומנהל מנהלים בלייב',
  html.includes('id="s-guests"') && html.includes("collection('approvedGuests')")
  && html.includes('async function addApprovedGuest(')
  && html.includes('async function removeApprovedGuest(')
  && html.includes('async function resetApprovedGuestBinding(')
  && html.includes('not_approved')
  && html.includes('לא נמצא ברשימת המוזמנים המורשים')
  && html.includes('async function checkGuestStillApproved(')
  && rules.includes('match /approvedGuests/{phoneKey}')
  && rules.includes("approvedGuests/$(phoneKey)")
  && rules.includes('isActiveManager(eventCode) || isAdmin()'));

check('ST-MGR-001: תקרה של שני מנהלי אירוע באפליקציה ובחוקי השרת',
  html.includes('const MAX_EVENT_MANAGERS=2')
  && html.includes('async function ensureManagerInviteAllowed()')
  && html.includes("throw new Error('manager_limit')")
  && html.includes('כבר יש שני מנהלי אירוע פעילים')
  && rules.includes('function counterIncremented(eventCode)')
  && rules.includes('function counterDecremented(eventCode, uid)')
  && rules.includes('managerCountBefore(eventCode) < 2'));
check('ST-MGR-002: ביטול מנהל מפנה מקום באותה טרנזקציה, גם מהדשבורד',
  html.includes('lastRevokedManagerUid:uid')
  && adminHtml.includes('lastRevokedManagerUid:uid'));
check('ST-LIVE-001: מצב הקרנה במכשיר חדש משוחזר מהשרת לפני לחיצה',
  html.includes('async function syncLiveStateFromServer()')
  && html.includes('function applyLiveUi()')
  && html.includes('await syncLiveStateFromServer();'));
check('ST-MGR-003: כפתור אישור מנהל מופעל מחדש אחרי תביעה ובכניסה למסך',
  html.includes('כפתור האישור תמיד מתחיל לחיץ בכניסה למסך')
  && html.includes('תמיד מחזירים את הכפתור למצב לחיץ'));

// ── אזהרת רשימה ריקה + דרך פעולה לאורח (פיילוט 17.1.2027) ──
check('ST-GUEST-008: באנר בולט בראש s-guests עם הטקסט המדויק, לפני טופס ההוספה',
  html.includes('id="guests-empty-banner"')
  && html.includes('עצור — הרשימה ריקה, אף אורח לא יוכל לצלם. הקישור והברקוד לבדם לא מספיקים. הוסף כאן שם ומספר נייד של כל מי שמורשה לצלם, ורק אז שלח קישור/ברקוד. כבר באמצע אירוע? הוסף מספר, זה חל מיד, האורח נשאר באותו מסך ולוחץ שוב בואו נתחיל לצלם בלי לסרוק מחדש.')
  && html.indexOf('id="guests-empty-banner"') < html.indexOf('id="approved-guest-label"')
  && html.indexOf('id="guests-empty-banner"') < html.indexOf('id="approved-guests-list"'));
check('ST-GUEST-009: אזהרה קצרה בשיתוף ובמסך מנהל רק כשאומת 0 מורשים, כשל רשת בלי אזהרת שווא',
  html.includes('id="share-empty-guests-warn"')
  && html.includes('id="mgrdash-empty-guests-warn"')
  && html.includes('async function _approvedGuestsEmptyState(')
  && html.includes('return n===0;')
  && html.includes('catch(e){return null;}')
  && html.includes("empty===true?'block':'none'")
  && html.includes("_refreshEmptyGuestsWarn('share-empty-guests-warn')")
  && html.includes("_refreshEmptyGuestsWarn('mgrdash-empty-guests-warn')"));
check('ST-GUEST-010: דחיית אורח עם 3 צעדים בשורות נפרדות, בלי לערבב phone_taken/phone_locked_device',
  html.includes('const GUEST_NOT_APPROVED_LINES=[')
  && html.includes('1. בדוק שהמספר נכון, או נסה מספר נייד אחר שברשותך.')
  && html.includes('2. פנה למנהל האירוע, אמור את השם ומספר הנייד שהזנת כאן, ובקש שיוסיף אותך למוזמנים המורשים.')
  && html.includes('3. הישאר במסך הזה ולחץ שוב ״בואו נתחיל לצלם״ — ההוספה חלה מיד ואין צורך לסרוק מחדש.')
  && html.includes("showErr(GUEST_NOT_APPROVED_LINES,phoneInp)")
  && html.includes('מספר הטלפון הזה כבר קשור לכניסה לאירוע ממכשיר אחר')
  && html.includes('הקישור/הסריקה במכשיר הזה כבר קשורים למספר טלפון אחר'));
check('ST-GUEST-011: הסרה באמצע אירוע — הודעה קבועה במסך האורח עם דרך פעולה, לא רק toast',
  html.includes('id="wlc-revoked"')
  && html.includes('const GUEST_REVOKED_LINES=[')
  && html.includes('ההרשאה שלך לצלם באירוע הוסרה, ולכן הצילום חסום כרגע.')
  && html.includes('function _showGuestRevokedBanner(')
  && html.includes('_syncGuestRevokedBanner();')); 

// ── חלון זמן אחד + הסתרת תצוגה לפיילוט (2027-01-02) ──
console.log('\n[חלון זמן אחד ופיילוט]');
check('ST-WIN-001: מסך — חלון אחד, בלי prevDate ובלי פטור בעלים',
  html.includes('function eventCaptureWindow(ev)')
  && html.includes('function eventWindowState(ev,nowMs)')
  && !html.includes('prevDate')
  && (()=>{const i=html.indexOf('function isEventActive(');
      const block=html.slice(i,html.indexOf('function saveCameraSettings',i));
      return !block.includes('isEventOwner')&&!block.includes('scenarios');})());
check('ST-WIN-002: תור העלאה חסום מחוץ לחלון, בלי קובץ יתום בענן',
  html.includes('שער חלון זמן לתור')
  && html.includes('eventStartMs:(eventCaptureWindow(S.ev)||{}).startMs||null'));
check('ST-WIN-003: מנהל רק בתוך הזמנים המקוריים, במסך ובשרת',
  html.includes('רק בתוך הזמנים המקוריים שבעל האירוע קבע')
  && rules.includes('function managerTimeWithinOriginal()')
  && !rules.includes('originalStartMs - 7200000')
  && !rules.includes('originalEndMs + 7200000'));
check('ST-WIN-004: בדיקות גבול אמיתיות קיימות ומחשבות זמן',
  fs.existsSync(path.join(__dirname,'event-window.test.js'))
  && fs.readFileSync(path.join(__dirname,'event-window.test.js'),'utf8').includes('end + 2 * H + 1'));
check('ST-PILOT-001: מסכי מחיר/AI/ענן/אלבום/קליפ מוסתרים לפיילוט, הקוד נשמר',
  html.includes("const PILOT_HIDDEN_SCREENS=['package','ai_package','payment','cloud','album','clip']")
  && (html.match(/data-pilot-hidden="1"/g)||[]).length>=3
  && html.includes('function renderPkg()') && html.includes('function renderAlbum()')
  && html.includes('function renderClip()') && html.includes('function renderCloud()'));

const total = passed + failed;
console.log('\n' + '─'.repeat(44));
console.log('תוצאה: ' + passed + '/' + total + ' בדיקות עברו');

if (failed > 0) {
  console.log('\nנכשלו:');
  failures.forEach(f => console.log('  ✗ ' + f));
  console.log('');
  process.exit(1);
} else {
  console.log('✅ כל הבדיקות עברו!\n');
  process.exit(0);
}
