/**
 * אזהרת רשימת מורשים ריקה + דרך פעולה לאורח נדחה/מוסר.
 * באנר בולט בראש s-guests, אזהרה קצרה בשיתוף/מנהל רק כשאומת 0 מורשים
 * מהשרת (כשל רשת לא מציג אזהרת שווא), הודעת דחייה עם 3 צעדים בשורות
 * נפרדות RTL בלי לערבב phone_taken/phone_locked_device, והודעת הסרה
 * קבועה במסך האורח — לא רק toast.
 */
const { test, expect } = require('@playwright/test');
const W = require('../helpers/world');

const BANNER_TEXT = 'עצור — הרשימה ריקה, אף אורח לא יוכל לצלם. הקישור והברקוד לבדם לא מספיקים. הוסף כאן שם ומספר נייד של כל מי שמורשה לצלם, ורק אז שלח קישור/ברקוד. כבר באמצע אירוע? הוסף מספר, זה חל מיד, האורח נשאר באותו מסך ולוחץ שוב בואו נתחיל לצלם בלי לסרוק מחדש.';

async function clearApproved(page) {
  await page.evaluate(() => {
    Object.keys(window.__store)
      .filter(k => k.includes('/approvedGuests/'))
      .forEach(k => { delete window.__store[k]; });
  });
}

async function vis(page, id) {
  return page.evaluate((elId) => {
    const el = document.getElementById(elId);
    if (!el) return { exists: false, visible: false, text: '' };
    const r = el.getBoundingClientRect();
    return {
      exists: true,
      visible: getComputedStyle(el).display !== 'none' && r.height > 0,
      text: el.textContent.trim(),
      top: r.top,
      dir: getComputedStyle(el).direction,
    };
  }, id);
}

async function guestEnter(browser, snap, { name, phone, uid }) {
  const guest = await W.openActor(browser);
  if (snap) await W.restoreServer(guest.page, snap);
  else await W.seedWorld(guest.page);
  await guest.page.evaluate((code) => {
    history.replaceState({}, '', './?code=' + code);
    handleDeepLink();
  }, 'EVWORLD1');
  await guest.page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  if (uid) {
    await guest.page.evaluate((u) => {
      auth.currentUser = { uid: u, isAnonymous: true };
      mpCurrentUser = auth.currentUser;
    }, uid);
  }
  await guest.page.fill('#wlc-guest-name', name);
  await guest.page.fill('#wlc-guest-phone', phone);
  await guest.page.evaluate(() => startPhotographing());
  await guest.page.waitForTimeout(500);
  return guest;
}

test('EMPTY-01: בעלים — באנר בולט בראש הרשימה ואזהרה בשיתוף כשריק, נעלמים אחרי הוספה', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await clearApproved(owner.page);
  await W.enterAs(owner.page, 'owner', active);

  await owner.page.evaluate(() => nav('guests'));
  await owner.page.waitForFunction(() =>
    getComputedStyle(document.getElementById('guests-empty-banner')).display !== 'none');
  const banner = await vis(owner.page, 'guests-empty-banner');
  expect(banner.visible).toBe(true);
  expect(banner.text).toBe(BANNER_TEXT);
  expect(banner.dir).toBe('rtl');
  const order = await owner.page.evaluate(() => {
    const b = document.getElementById('guests-empty-banner');
    const add = document.querySelector('[data-testid="btn-add-approved-guest"]');
    const list = document.getElementById('approved-guests-list');
    // הבאנר בראש המסך: לפני טופס ההוספה ולפני הרשימה בתחתית
    return {
      beforeAdd: !!(b.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING),
      beforeList: !!(b.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING),
      fontSize: parseFloat(getComputedStyle(b).fontSize),
    };
  });
  expect(order.beforeAdd).toBe(true);
  expect(order.beforeList).toBe(true);
  expect(order.fontSize).toBeGreaterThanOrEqual(14); // לא טקסט קטן

  await owner.page.evaluate(() => nav('share'));
  await owner.page.waitForFunction(() =>
    getComputedStyle(document.getElementById('share-empty-guests-warn')).display !== 'none');
  const warn = await vis(owner.page, 'share-empty-guests-warn');
  expect(warn.visible).toBe(true);
  expect(warn.text).toContain('רשימת המורשים ריקה');
  expect(warn.text).toContain('אף אורח לא יוכל לצלם');
  const warnBeforeLink = await owner.page.evaluate(() => {
    const w = document.getElementById('share-empty-guests-warn');
    const link = document.getElementById('sh-link');
    return !!(w.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(warnBeforeLink).toBe(true); // לפני שליחת הקישור

  // הוספת מורשה אחד מסירה את שתי האזהרות
  await owner.page.evaluate(async () => {
    nav('guests');
    await addApprovedGuest('050-1111111', 'מוזמן ראשון');
    await new Promise(res => setTimeout(res, 300));
  });
  expect((await vis(owner.page, 'guests-empty-banner')).visible).toBe(false);
  await owner.page.evaluate(() => nav('share'));
  await owner.page.waitForTimeout(400);
  expect((await vis(owner.page, 'share-empty-guests-warn')).visible).toBe(false);
  expect(owner.errors).toEqual([]);
  await owner.context.close();
});

test('EMPTY-02: מנהל — אזהרה במסך המנהל כשריק, אין אזהרה כשיש מורשים', async ({ browser }) => {
  const mgr = await W.openActor(browser);
  const { active } = await W.seedWorld(mgr.page);
  await W.enterAs(mgr.page, 'manager', active);

  // ברירת המחדל של העולם: יש מורשים — אין אזהרה
  await mgr.page.evaluate(() => nav('manager_dashboard'));
  await mgr.page.waitForTimeout(400);
  expect((await vis(mgr.page, 'mgrdash-empty-guests-warn')).visible).toBe(false);

  await clearApproved(mgr.page);
  await mgr.page.evaluate(() => { nav('guests'); });
  await mgr.page.waitForFunction(() =>
    getComputedStyle(document.getElementById('guests-empty-banner')).display !== 'none');
  await mgr.page.evaluate(() => nav('manager_dashboard'));
  await mgr.page.waitForFunction(() =>
    getComputedStyle(document.getElementById('mgrdash-empty-guests-warn')).display !== 'none');
  const warn = await vis(mgr.page, 'mgrdash-empty-guests-warn');
  expect(warn.visible).toBe(true);
  expect(warn.text).toContain('רשימת המורשים ריקה');
  // פתיחת פאנל השיתוף לא מסתירה את האזהרה
  await mgr.page.evaluate(() => showGuestSharePanel());
  await mgr.page.waitForTimeout(300);
  expect((await vis(mgr.page, 'mgrdash-empty-guests-warn')).visible).toBe(true);
  expect(mgr.errors).toEqual([]);
  await mgr.context.close();
});

test('EMPTY-03: כשל רשת בבדיקת הרשימה — לא מוצגת אזהרת שווא', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await clearApproved(owner.page); // באמת ריק, אבל הבדיקה תיכשל
  await W.enterAs(owner.page, 'owner', active);
  await owner.page.evaluate(() => {
    const orig = db.collection.bind(db);
    db.collection = function (name) {
      const c = orig(name);
      if (name !== 'events') return c;
      const origDoc = c.doc.bind(c);
      c.doc = function (id) {
        const d = origDoc(id);
        const origCol = d.collection.bind(d);
        d.collection = function (sub) {
          const sc = origCol(sub);
          if (sub === 'approvedGuests') {
            sc.get = function () { return Promise.reject(new Error('network-down')); };
          }
          return sc;
        };
        return d;
      };
      return c;
    };
  });

  await owner.page.evaluate(() => nav('share'));
  await owner.page.waitForTimeout(500);
  expect((await vis(owner.page, 'share-empty-guests-warn')).visible).toBe(false);

  await owner.page.evaluate(() => nav('guests'));
  await owner.page.waitForTimeout(500);
  expect((await vis(owner.page, 'guests-empty-banner')).visible).toBe(false);
  const listText = await owner.page.evaluate(() =>
    document.getElementById('approved-guests-list').textContent);
  expect(listText).toContain('טעינת הרשימה נכשלה');
  await owner.context.close();
});

test('EMPTY-04: אורח נדחה מקבל 3 צעדים בשורות נפרדות, ואחרי הוספה נכנס מאותו מסך בלי סריקה', async ({ browser }) => {
  const guest = await guestEnter(browser, null,
    { name: 'לא מוזמן', phone: '050-9999999', uid: 'guest-unapproved-empty' });
  const r = await guest.page.evaluate(() => {
    const err = document.getElementById('wlc-err');
    const lines = Array.from(document.querySelectorAll('#wlc-err-text > div'))
      .map(d => d.textContent);
    return {
      cur: S.cur,
      visible: getComputedStyle(err).display !== 'none',
      dir: getComputedStyle(document.getElementById('wlc-err-text')).direction,
      lines,
    };
  });
  expect(r.cur).toBe('welcome'); // בלי מצלמה
  expect(r.visible).toBe(true);
  expect(r.dir).toBe('rtl');
  expect(r.lines.length).toBe(4); // כותרת + 3 צעדים, שורה לכל צעד
  expect(r.lines[0]).toContain('לא נמצא ברשימת המוזמנים המורשים');
  expect(r.lines[1]).toContain('בדוק שהמספר נכון');
  expect(r.lines[1]).toContain('נסה מספר נייד אחר');
  expect(r.lines[2]).toContain('פנה למנהל האירוע');
  expect(r.lines[2]).toContain('השם ומספר הנייד שהזנת');
  expect(r.lines[2]).toContain('למוזמנים המורשים');
  expect(r.lines[3]).toContain('הישאר במסך הזה');
  expect(r.lines[3]).toContain('בואו נתחיל לצלם');
  expect(r.lines[3]).toContain('אין צורך לסרוק מחדש');
  expect(r.lines.join(' ')).not.toContain('ממכשיר אחר'); // לא phone_taken

  // מנהל מוסיף אותו באמצע האירוע; האורח נשאר באותו מסך ולוחץ שוב
  const snap = await W.snapshotServer(guest.page);
  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap);
  const { active } = await W.seedWorld(mgr.page);
  await W.restoreServer(mgr.page, snap);
  await W.enterAs(mgr.page, 'manager', active);
  const added = await mgr.page.evaluate(async () => {
    nav('guests');
    return addApprovedGuest('050-9999999', 'לא מוזמן');
  });
  expect(added).toBe(true);
  const snap2 = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  await W.restoreServer(guest.page, snap2);
  await guest.page.evaluate(() => startPhotographing());
  await guest.page.waitForFunction(() => S.cur === 'camera');
  await guest.context.close();
});

test('EMPTY-05: phone_taken ו-phone_locked_device נשארות הודעות נפרדות בלי צעדי הדחייה', async ({ browser }) => {
  const g1 = await guestEnter(browser, null,
    { name: 'אורחת ראשונה', phone: '050-1111111', uid: 'guest-empty-dev-1' });
  expect(await g1.page.evaluate(() => S.cur)).toBe('camera');

  // אותו מכשיר, מספר אחר — נעול למספר הראשון
  const locked = await g1.page.evaluate(async () => {
    document.getElementById('wlc-guest-name').value = 'אורחת ראשונה';
    document.getElementById('wlc-guest-phone').value = '050-2222222';
    await startPhotographing();
    return {
      lines: Array.from(document.querySelectorAll('#wlc-err-text > div')).map(d => d.textContent),
    };
  });
  expect(locked.lines.length).toBe(1);
  expect(locked.lines[0]).toContain('כבר קשורים למספר טלפון אחר');
  expect(locked.lines[0]).not.toContain('בדוק שהמספר נכון');
  const snap = await W.snapshotServer(g1.page);
  await g1.context.close();

  // אותו מספר, מכשיר אחר — תפוס
  const g2 = await guestEnter(browser, snap,
    { name: 'מתחזה', phone: '050-1111111', uid: 'guest-empty-dev-2' });
  const taken = await g2.page.evaluate(() => ({
    cur: S.cur,
    lines: Array.from(document.querySelectorAll('#wlc-err-text > div')).map(d => d.textContent),
  }));
  expect(taken.cur).toBe('welcome');
  expect(taken.lines.length).toBe(1);
  expect(taken.lines[0]).toContain('ממכשיר אחר');
  expect(taken.lines[0]).not.toContain('בדוק שהמספר נכון');
  expect(taken.lines[0]).not.toContain('לא נמצא ברשימת המוזמנים המורשים');
  await g2.context.close();
});

test('EMPTY-06: הסרה באמצע אירוע — הודעה קבועה עם דרך פעולה, לא רק toast', async ({ browser }) => {
  const guest = await guestEnter(browser, null,
    { name: 'אורח שיוסר', phone: '050-1111111', uid: 'guest-empty-removed' });
  expect(await guest.page.evaluate(() => S.cur)).toBe('camera');
  const snap = await W.snapshotServer(guest.page);
  await guest.context.close();

  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap);
  const { active } = await W.seedWorld(mgr.page);
  await W.restoreServer(mgr.page, snap);
  await W.enterAs(mgr.page, 'manager', active);
  const removed = await mgr.page.evaluate(async () => {
    nav('guests');
    return removeApprovedGuest('050-1111111');
  });
  expect(removed).toBe(true);
  const snap2 = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  // האורח המחובר מגלה את ההסרה בבדיקה החיה
  const back = await W.openActor(browser);
  await W.restoreServer(back.page, snap2);
  await W.enterAs(back.page, 'guest', active);
  const r = await back.page.evaluate(async () => {
    auth.currentUser = { uid: 'guest-empty-removed', isAnonymous: true };
    mpCurrentUser = auth.currentUser;
    S.guestName = 'אורח שיוסר'; S.guestPhone = '0501111111'; S.cur = 'camera';
    localStorage.setItem('mp_guest_phone', '0501111111');
    const still = await checkGuestStillApproved();
    const el = document.getElementById('wlc-revoked');
    return {
      still, cur: S.cur,
      visible: getComputedStyle(el).display !== 'none',
      lines: Array.from(el.querySelectorAll('div')).map(d => d.textContent),
    };
  });
  expect(r.still).toBe(false);
  expect(r.cur).toBe('welcome');
  expect(r.visible).toBe(true);
  expect(r.lines.length).toBeGreaterThanOrEqual(4);
  expect(r.lines[0]).toContain('ההרשאה שלך לצלם באירוע הוסרה');
  expect(r.lines.join(' ')).toContain('פנה למנהל האירוע');
  expect(r.lines.join(' ')).toContain('השם ומספר הנייד שהזנת');
  expect(r.lines.join(' ')).toContain('הישאר במסך הזה');
  expect(r.lines.join(' ')).toContain('אין צורך לסרוק מחדש');

  // נשארת גם אחרי שה-toast נעלם וגם אחרי רינדור מחדש של מסך הפתיחה
  await back.page.waitForTimeout(3600);
  const toastShown = await back.page.evaluate(() =>
    document.getElementById('toast').classList.contains('show'));
  expect(toastShown).toBe(false);
  expect((await vis(back.page, 'wlc-revoked')).visible).toBe(true);
  await back.page.evaluate(() => renderWlc());
  expect((await vis(back.page, 'wlc-revoked')).visible).toBe(true);

  // מנהל מחזיר אותו לרשימה — לחיצה שוב מאותו מסך מכניסה ומסירה את ההודעה
  const mgr2 = await W.openActor(browser);
  await W.restoreServer(mgr2.page, snap2);
  await W.enterAs(mgr2.page, 'manager', active);
  const readded = await mgr2.page.evaluate(async () => {
    nav('guests');
    return addApprovedGuest('050-1111111', 'אורח שיוסר');
  });
  expect(readded).toBe(true);
  const snap3 = await W.snapshotServer(mgr2.page);
  await mgr2.context.close();

  await W.restoreServer(back.page, snap3);
  await back.page.fill('#wlc-guest-name', 'אורח שיוסר');
  await back.page.fill('#wlc-guest-phone', '050-1111111');
  await back.page.evaluate(() => startPhotographing());
  await back.page.waitForFunction(() => S.cur === 'camera');
  expect((await vis(back.page, 'wlc-revoked')).visible).toBe(false);
  await back.context.close();
});
