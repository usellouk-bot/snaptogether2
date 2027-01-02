/**
 * Momenpix — בדיקות גבול אמיתיות לחלון הזמן האחד.
 * חלון: מההתחלה שבעל האירוע קבע עד הסיום שקבע + שעתיים.
 * מחלץ את הפונקציות האמיתיות מ-index.html ומחשב גבולות, לא רק מחפש טקסט.
 * Run: node tests/event-window.test.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extract(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  const b = html.indexOf(endMarker, a);
  assert(a >= 0 && b > a, 'marker not found: ' + startMarker);
  return html.slice(a, b);
}

// eventWindowMs + EVENT_GRACE_MS + eventCaptureWindow + eventWindowState
const core = extract('function eventWindowMs(', 'function stampEventWindow(');
// getActiveScenario + _makeScenarioId (needs S stub)
const scenario = extract('function _makeScenarioId(', 'async function deleteScenario');
// isEventActive + canCaptureNow (needs S stub)
const active = extract('function isEventActive(', 'function saveCameraSettings');

const S = { ev: null, scList: [], isGuest: false };
const api = new Function('S',
  core + scenario + active +
  ';return {eventWindowMs,eventCaptureWindow,eventWindowState,getActiveScenario,isEventActive,canCaptureNow};'
)(S);

const H = 3600000;
let passed = 0;
function eq(actual, expected, name) {
  assert.strictEqual(actual, expected, name + ': got ' + actual + ' want ' + expected);
  passed++; console.log('  ✓ ' + name);
}

// ── גבולות מדויקים לפי startMs/endMs ──
const start = Date.UTC(2027, 0, 10, 17, 0, 0); // 19:00 ישראל בחורף
const end = start + 4 * H;
const ev = { startMs: start, endMs: end };
eq(api.eventWindowState(ev, start - 1), 'before', 'מילישנייה לפני ההתחלה — סגור');
eq(api.eventWindowState(ev, start), 'open', 'בדיוק בהתחלה — פתוח');
eq(api.eventWindowState(ev, end), 'open', 'בדיוק בסיום שקבע הבעלים — פתוח');
eq(api.eventWindowState(ev, end + 2 * H - 1), 'open', 'רגע לפני סיום+שעתיים — פתוח');
eq(api.eventWindowState(ev, end + 2 * H), 'open', 'בדיוק סיום+שעתיים — פתוח');
eq(api.eventWindowState(ev, end + 2 * H + 1), 'after', 'מילישנייה אחרי סיום+שעתיים — סגור');
eq(api.eventWindowState(ev, start - 2 * H), 'before', 'שעתיים לפני ההתחלה — סגור (אין הקדמה)');

// ── באג prevDate הישן: אירוע מחר 19:00, היום 20:00 — סגור ──
const tomorrow = { date: '2027-01-11', startTime: '19:00', endTime: '23:00' };
const todayEvening = new Date('2027-01-10T20:00:00').getTime();
eq(api.eventWindowState(tomorrow, todayEvening), 'before', 'אירוע מחר לא פתוח היום בערב');

// ── חוצה חצות: 19:00–02:00, גרייס עד 04:00 למחרת ──
const night = { date: '2027-01-10', startTime: '19:00', endTime: '02:00' };
eq(api.eventWindowState(night, new Date('2027-01-10T18:59:59').getTime()), 'before', 'חוצה־חצות: לפני 19:00 סגור');
eq(api.eventWindowState(night, new Date('2027-01-11T01:00:00').getTime()), 'open', 'חוצה־חצות: 01:00 פתוח');
eq(api.eventWindowState(night, new Date('2027-01-11T04:00:00').getTime()), 'open', 'חוצה־חצות: 04:00 בדיוק פתוח');
eq(api.eventWindowState(night, new Date('2027-01-11T04:00:00').getTime() + 1), 'after', 'חוצה־חצות: אחרי 04:00 סגור');
eq(api.eventWindowState(night, new Date('2027-01-09T20:00:00').getTime()), 'before', 'חוצה־חצות: ערב קודם סגור');

// ── חסר/פגום — סגור, לא פתוח ──
eq(api.eventWindowState(null, start), 'invalid', 'אין אירוע — invalid');
eq(api.eventWindowState({}, start), 'invalid', 'אין זמנים — invalid');
eq(api.eventWindowState({ startMs: end, endMs: start }, start), 'invalid', 'סיום לפני התחלה — invalid');
eq(api.eventWindowState({ date: '2027-01-10' }, start), 'invalid', 'תאריך בלי שעות — invalid');

// ── startMs מהשרת גובר על מחרוזות (הסכמה בין מכשירים/אזורי זמן) ──
const mixed = { date: '2027-01-10', startTime: '19:00', endTime: '23:00', startMs: start, endMs: end };
eq(api.eventCaptureWindow(mixed).startMs, start, 'startMs מהשרת הוא המקור');

// ── בעלים/מנהל/אורח: אותו חלון, אין פטור ──
S.ev = { startMs: start, endMs: end };
S.isGuest = false;
eq(api.isEventActive(start - 1), false, 'בעלים לפני ההתחלה — לא מצלם');
eq(api.isEventActive(end + 2 * H + 1), false, 'בעלים אחרי סיום+שעתיים — לא מצלם');
S.isGuest = true;
eq(api.isEventActive(start), true, 'אורח בהתחלה — מצלם');

// ── תרחיש מחוץ לחלון לא פותח ולא מתייג ──
S.ev = { date: '2027-01-10', startTime: '19:00', endTime: '23:00' };
S.scList = [{ n: 'מוקדם', d: '2027-01-10', s: '10:00', e: '12:00', c: 5 }];
eq(api.getActiveScenario(new Date('2027-01-10T11:00:00').getTime()).id, 'main',
  'תרחיש בבוקר לא פעיל ולא פותח צילום');
eq(api.eventWindowState(S.ev, new Date('2027-01-10T11:00:00').getTime()), 'before',
  'בוקר של יום האירוע — חלון סגור');
S.scList = [{ n: 'חופה', d: '2027-01-10', s: '20:00', e: '21:00', c: 5 }];
eq(api.getActiveScenario(new Date('2027-01-10T20:30:00').getTime()).n, 'חופה',
  'תרחיש בתוך החלון מתייג');
eq(api.getActiveScenario(new Date('2027-01-11T00:30:00').getTime()).id, 'main',
  'בשעתיים הנוספות — ראשי, לא תרחיש');

console.log('\nתוצאה: ' + passed + '/' + passed + ' בדיקות גבול חלון זמן עברו');
