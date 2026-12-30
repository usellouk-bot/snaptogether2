/**
 * עולם סימולציה מלא — אירוע אחד, כל התפקידים, מקצה לקצה.
 * בעלים, מנהל שאינו בעלים, אורחים במכשירים נפרדים, הקרנה סלקטיבית,
 * גלריה והורדה לבעלים בלבד, אירוע שהסתיים, אורח זכור וסמל.
 * השרת המדומה עובר בין המכשירים בצילום מצב, כמו Firestore אמיתי.
 */
const { test, expect } = require('@playwright/test');
const W = require('../helpers/world');

test('WORLD-01: אורח מצטרף מהקישור, מזין שם וטלפון, מגיע למצלמה', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { active } = await W.seedWorld(guest.page);
  await guest.page.evaluate((code) => {
    history.replaceState({}, '', './?code=' + code);
    handleDeepLink();
  }, active.code);
  await guest.page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  await guest.page.fill('#wlc-guest-name', 'אורחת ראשונה');
  await guest.page.fill('#wlc-guest-phone', '050-1111111');
  await guest.page.evaluate(() => startPhotographing());
  await guest.page.waitForFunction(() => S.cur === 'camera');
  const r = await guest.page.evaluate(() => ({
    name: S.guestName, remembered: JSON.parse(localStorage.getItem('mp_guest_event') || 'null'),
  }));
  expect(r.name).toBe('אורחת ראשונה');
  expect(r.remembered.code).toBe(active.code);
  expect(guest.errors).toEqual([]);
  await guest.context.close();
});

test('WORLD-02: שני אורחים מצלמים, התמונות מגיעות לשרת המשותף עם שמותיהם', async ({ browser }) => {
  const g1 = await W.openActor(browser);
  const { active } = await W.seedWorld(g1.page);
  await W.enterAs(g1.page, 'guest', active);
  await g1.page.evaluate(async (pixel) => {
    S.guestName = 'אורח אחד';
    nav('camera');
    await uploadPhoto(pixel, { uploaderName: 'אורח אחד', captureId: 'world-cap-1' });
    await processUploadQueue();
  }, W.PIXEL);
  await g1.page.waitForFunction(() =>
    (window.__photosDocs || []).some(p => p.captureId === 'world-cap-1') ||
    (window.__savedDocs || []).some(d => JSON.stringify(d).includes('world-cap-1')));
  const snap1 = await W.snapshotServer(g1.page);
  await g1.context.close();

  const g2 = await W.openActor(browser);
  await W.restoreServer(g2.page, snap1);
  await W.enterAs(g2.page, 'guest', active);
  await g2.page.evaluate(async (pixel) => {
    S.guestName = 'אורחת שתיים';
    nav('camera');
    await uploadPhoto(pixel, { uploaderName: 'אורחת שתיים', captureId: 'world-cap-2' });
    await processUploadQueue();
  }, W.PIXEL);
  await g2.page.waitForFunction(() =>
    (window.__photosDocs || []).some(p => p.captureId === 'world-cap-2') ||
    (window.__savedDocs || []).some(d => JSON.stringify(d).includes('world-cap-2')));
  expect(g2.errors).toEqual([]);
  await g2.context.close();
});

test('WORLD-03: בעלים רואה בגלריה את כל התמונות, כולל מטושטשת וחשוכה', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  const photos = [
    W.makePhoto({ id: 'w-sharp', uploaderName: 'אורח אחד' }),
    W.makePhoto({ id: 'w-blurry', uploaderName: 'אורחת שתיים', curator_p0: { technical: 20, sharpness: 10, exposure: 80 } }),
    W.makePhoto({ id: 'w-dark', uploaderName: 'אורח שלוש', curator_p0: { technical: 25, sharpness: 90, exposure: 5 } }),
  ];
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, photos);
  await W.enterAs(owner.page, 'owner', active);
  const r = await owner.page.evaluate(async () => {
    nav('gallery');
    await new Promise(res => setTimeout(res, 300));
    return {
      role: currentEventRole(),
      shown: document.querySelectorAll('#gal-grid img, #gal-grid .gal-item, #s-gallery img').length,
      downloadVisible: getComputedStyle(document.getElementById('gal-download-btn')).display !== 'none',
    };
  });
  expect(r.role).toBe('owner');
  expect(r.shown).toBeGreaterThanOrEqual(3);
  expect(r.downloadVisible).toBe(true);
  expect(owner.errors).toEqual([]);
  await owner.context.close();
});

test('WORLD-04: הקרנה סלקטיבית — חדה עולה, מטושטשת וחשוכה ומוסתרת לא', async ({ browser }) => {
  const screen = await W.openActor(browser, { viewport: { width: 1280, height: 720 } });
  const { active } = await W.seedWorld(screen.page);
  const photos = [
    W.makePhoto({ id: 'p-sharp' }),
    W.makePhoto({ id: 'p-blurry', curator_p0: { technical: 20, sharpness: 10, exposure: 80 } }),
    W.makePhoto({ id: 'p-dark', curator_p0: { technical: 25, sharpness: 90, exposure: 5 } }),
    W.makePhoto({ id: 'p-hidden', hiddenFromProjection: true }),
    W.makePhoto({ id: 'p-unscored', curator_p0: null }),
  ];
  const r = await screen.page.evaluate((ps) => {
    const kept = filterProjPhotos(ps).map(p => p.id);
    const rotation = buildProjRotation(filterProjPhotos(ps)).map(p => p.id);
    return { kept, rotation };
  }, photos);
  expect(r.kept).toContain('p-sharp');
  expect(r.kept).toContain('p-unscored');
  expect(r.kept).not.toContain('p-blurry');
  expect(r.kept).not.toContain('p-dark');
  expect(r.kept).not.toContain('p-hidden');
  expect(r.rotation[0]).toBe('p-sharp');
  await screen.context.close();
});

test('WORLD-05: מנהל שאינו בעלים מתפעל אבל לא מוריד ולא נכנס למסכי בעלים', async ({ browser }) => {
  const mgr = await W.openActor(browser);
  const { active } = await W.seedWorld(mgr.page);
  await mgr.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'm-1' })]);
  await W.enterAs(mgr.page, 'manager', active);
  const r = await mgr.page.evaluate(async () => {
    const role = currentEventRole();
    nav('gallery');
    await new Promise(res => setTimeout(res, 300));
    const dlBtn = document.getElementById('gal-download-btn');
    nav('download');
    const afterDownloadNav = S.cur;
    nav('live');
    return {
      role, canOwn: canOwnEvent(), canOperate: canOperateEvent(),
      dlHidden: !dlBtn || getComputedStyle(dlBtn).display === 'none',
      afterDownloadNav, liveScreen: S.cur,
    };
  });
  expect(r.role).toBe('manager');
  expect(r.canOwn).toBe(false);
  expect(r.canOperate).toBe(true);
  expect(r.dlHidden).toBe(true);
  expect(r.afterDownloadNav).not.toBe('download');
  expect(mgr.errors).toEqual([]);
  await mgr.context.close();
});

test('WORLD-06: אורח לא מגיע להורדה, לאלבום, לאחסון ולאירוע אחר', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { active } = await W.seedWorld(guest.page);
  await W.enterAs(guest.page, 'guest', active);
  const r = await guest.page.evaluate(() => {
    const out = {};
    ['download', 'album', 'storage', 'share', 'payment'].forEach(s => { nav(s); out[s] = S.cur; });
    out.allowed = GUEST_ALLOWED.slice();
    return out;
  });
  ['download', 'album', 'storage', 'share', 'payment'].forEach(s => expect(r[s]).not.toBe(s));
  expect(r.allowed).not.toContain('download');
  await guest.context.close();
});

test('WORLD-07: הורדה לבעלים בלבד — מנהל ואורח נחסמים גם בקריאה ישירה', async ({ browser }) => {
  for (const role of ['manager', 'guest']) {
    const actor = await W.openActor(browser);
    const { active } = await W.seedWorld(actor.page);
    await actor.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'dl-1' })]);
    await W.enterAs(actor.page, role, active);
    const r = await actor.page.evaluate(async () => {
      window.__saveAs = 0;
      nav('download');
      renderDL();
      await doDL();
      return { saveAs: window.__saveAs, body: document.getElementById('dl-body').textContent };
    });
    expect(r.saveAs).toBe(0);
    expect(r.body).toContain('רק לבעל האירוע');
    await actor.context.close();
  }
});

test('WORLD-08: אירוע שהסתיים — אורח לא מצלם, בעלים עדיין רואה גלריה', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { ended } = await W.seedWorld(guest.page);
  await guest.page.evaluate((ev) => {
    window.__eventDoc = JSON.parse(JSON.stringify(ev));
    localStorage.setItem('mp_guest_event', JSON.stringify({
      code: ev.code, name: ev.name, guestName: 'אורח בדיקה', guestPhone: '', savedAt: Date.now() }));
    history.replaceState({}, '', './?code=' + ev.code);
    handleDeepLink();
  }, ended);
  await guest.page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  const g = await guest.page.evaluate(() => ({
    canCapture: canCaptureNow(),
    text: document.getElementById('s-welcome').textContent,
  }));
  expect(g.canCapture).toBe(false);
  expect(g.text).toContain('הסתיים');
  await guest.context.close();

  const owner = await W.openActor(browser);
  await W.seedWorld(owner.page);
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'end-1' })]);
  await W.enterAs(owner.page, 'owner', ended);
  const o = await owner.page.evaluate(async () => {
    nav('gallery');
    await new Promise(res => setTimeout(res, 300));
    return { screen: S.cur, role: currentEventRole() };
  });
  expect(o.screen).toBe('gallery');
  expect(o.role).toBe('owner');
  await owner.context.close();
});

test('WORLD-09: אורח זכור חוזר מהסמל ישר למצלמה, בלי קוד ובלי הזנה', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { active } = await W.seedWorld(guest.page);
  await guest.page.evaluate((ev) => {
    localStorage.setItem('mp_guest_event', JSON.stringify({
      code: ev.code, name: ev.name, guestName: 'אורחת זכורה', guestPhone: '050-2222222', savedAt: Date.now() }));
    localStorage.setItem('mp_guest_name', 'אורחת זכורה');
    history.replaceState({}, '', './');
    handleDeepLink();
  }, active);
  await guest.page.waitForFunction(() => S.cur === 'camera' && S.isGuest === true);
  const r = await guest.page.evaluate(() => ({ name: S.guestName, code: S.ev.code }));
  expect(r.name).toBe('אורחת זכורה');
  expect(r.code).toBe(active.code);
  await guest.context.close();
});

test('WORLD-10: כפתור הסמל מבטיח רק קישור, לא הורדת אפליקציה', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { active } = await W.seedWorld(guest.page);
  await W.enterAs(guest.page, 'guest', active);
  const r = await guest.page.evaluate(async () => {
    S.guestName = 'אורח בדיקה';
    nav('welcome');
    let prompted = false;
    _mpInstallPrompt = { prompt: () => { prompted = true; }, userChoice: Promise.resolve({ outcome: 'accepted' }) };
    await addToHomeScreen();
    return {
      card: document.getElementById('wlc-install-card').textContent,
      btn: document.getElementById('btn-add-home').textContent, prompted,
    };
  });
  expect(r.card).toContain('זה רק קישור על מסך הבית, לא מוריד אפליקציה');
  expect(r.btn).toContain('הוסף למסך הבית');
  expect(r.prompted).toBe(true);
  await guest.context.close();
});

test('WORLD-11: בעלים מחובר לא נחטף למצלמת אורח מהסמל', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await W.enterAs(owner.page, 'owner', active);
  const r = await owner.page.evaluate((ev) => {
    localStorage.setItem('mp_guest_event', JSON.stringify({
      code: ev.code, name: ev.name, guestName: 'אורח', guestPhone: '', savedAt: Date.now() }));
    history.replaceState({}, '', './');
    handleDeepLink();
    return { screen: S.cur, isGuest: S.isGuest, role: currentEventRole() };
  }, active);
  expect(r.isGuest).toBe(false);
  expect(r.role).toBe('owner');
  await owner.context.close();
});

test('WORLD-12: מסע מלא — אורחים מצלמים, מנהל מסתיר, הקרנה מסננת, בעלים מוריד', async ({ browser }) => {
  // אורח מצלם תמונה חדה ותמונה מטושטשת
  const guest = await W.openActor(browser);
  const { active } = await W.seedWorld(guest.page);
  await guest.page.evaluate((ps) => { window.__photosDocs = ps; }, [
    W.makePhoto({ id: 'j-sharp', uploaderName: 'אורח מסע' }),
    W.makePhoto({ id: 'j-blurry', uploaderName: 'אורח מסע', curator_p0: { technical: 15, sharpness: 8, exposure: 80 } }),
    W.makePhoto({ id: 'j-hide-me', uploaderName: 'אורחת מסע' }),
  ]);
  const snap = await W.snapshotServer(guest.page);
  await guest.context.close();

  // מנהל מסתיר תמונה מההקרנה
  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap);
  await W.enterAs(mgr.page, 'manager', active);
  const hidden = await mgr.page.evaluate(async () => {
    const ok = await hideFromProjection('j-hide-me', 'sim', true);
    const p = (window.__photosDocs || []).find(x => x.id === 'j-hide-me');
    return { ok, hidden: !!(p && p.hiddenFromProjection) };
  });
  expect(hidden.ok).not.toBe(false);
  const snap2 = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  // מסך הקרנה רואה רק את החדה
  const screen = await W.openActor(browser, { viewport: { width: 1280, height: 720 } });
  await W.restoreServer(screen.page, snap2);
  const kept = await screen.page.evaluate(() =>
    filterProjPhotos(window.__photosDocs || []).map(p => p.id));
  expect(kept).toEqual(['j-sharp']);
  await screen.context.close();

  // בעלים רואה הכול בגלריה ומסך ההורדה פתוח לו
  const owner = await W.openActor(browser);
  await W.restoreServer(owner.page, snap2);
  await W.enterAs(owner.page, 'owner', active);
  const r = await owner.page.evaluate(async () => {
    nav('gallery');
    await new Promise(res => setTimeout(res, 300));
    const shown = document.querySelectorAll('#s-gallery img').length;
    nav('download');
    renderDL();
    return { shown, screen: S.cur, hasBtn: !!document.getElementById('dl-btn') };
  });
  expect(r.shown).toBeGreaterThanOrEqual(3);
  expect(r.screen).toBe('download');
  expect(r.hasBtn).toBe(true);
  expect(owner.errors).toEqual([]);
  await owner.context.close();
});

// ── הרחבה 2026-12-30: כלל הממשקים והפעולות ────────────────────────────────

test('WORLD-13: בעלים פותח אירוע עם ענן שלו, מקבל קישור אורחים, אורח נכנס ממנו', async ({ browser }) => {
  const owner = await W.openActor(browser);
  await owner.page.evaluate(() => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'בעל אירוע' };
    DB.currentUser = { name: 'בעל אירוע', email: 'owner@sim.test', uid: 'sim-owner', role: 'owner' };
    startNew();
  });
  await expect(owner.page.locator('#s-create')).toHaveClass(/active/);
  await owner.page.fill('#c-name', 'אירוע שנפתח בסימולציה');
  await owner.page.fill('#c-date', W.isoDaysFromNow(0));
  await owner.page.fill('#c-start', '00:00');
  await owner.page.fill('#c-end', '23:59');
  await owner.page.fill('#c-o1n', 'בעל אירוע');
  await owner.page.fill('#c-o1p', '050-0000000');
  await owner.page.fill('#c-cloud-name', 'owner-cloud');
  await owner.page.fill('#c-upload-preset', 'owner-preset');
  await owner.page.fill('#c-cloud-folder', 'sim-event');
  await owner.page.evaluate(() => submitCreate());
  await owner.page.waitForFunction(() => S.cur === 'share');
  const created = await owner.page.evaluate(async () => {
    copyLink(); shareWA(); shareSMS(); shareEmail();
    nav('guests');
    document.getElementById('approved-guest-label').value = 'אורח מהקישור החדש';
    document.getElementById('approved-guest-phone').value = '050-3333333';
    await addApprovedGuest();
    const ev = window.__store['events/' + S.ev.code];
    return {
      code: S.ev.code, link: document.getElementById('sh-link').value,
      stored: ev && { ownerId: ev.ownerId, pilot: ev.pilot, paid: ev.paid, cloud: ev.storage && ev.storage.cloudName },
      copied: window.__copied.slice(), opened: window.__opened.slice(),
    };
  });
  expect(created.code).toBeTruthy();
  expect(created.link).toContain('?code=' + created.code);
  expect(created.stored).toEqual({ ownerId: 'sim-owner', pilot: true, paid: false, cloud: 'owner-cloud' });
  expect(created.copied.join(' ')).toContain(created.code);
  expect(created.opened.join(' ')).toMatch(/wa\.me/);
  expect(created.opened.join(' ')).toMatch(/sms:/);
  expect(created.opened.join(' ')).toMatch(/mailto:/);
  const snap = await W.snapshotServer(owner.page);
  expect(owner.errors).toEqual([]);
  await owner.context.close();

  const guest = await W.openActor(browser);
  await W.restoreServer(guest.page, snap);
  await guest.page.evaluate((code) => {
    window.__eventDoc = window.__store['events/' + code];
    history.replaceState({}, '', './?code=' + code);
    handleDeepLink();
  }, created.code);
  await guest.page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
  await guest.page.fill('#wlc-guest-name', 'אורח מהקישור החדש');
  await guest.page.fill('#wlc-guest-phone', '050-3333333');
  await guest.page.evaluate(() => startPhotographing());
  await guest.page.waitForFunction(() => S.cur === 'camera');
  expect(guest.errors).toEqual([]);
  await guest.context.close();
});

test('WORLD-14: בעלים מגדיר מנהל מהזמנה חד-פעמית, גבולותיו נשמרים, ביטול עובד', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await W.enterAs(owner.page, 'owner', active);
  const invite = await owner.page.evaluate(async () => {
    nav('share');
    showManagerInviteUI();
    createManagerInviteUI();
    await new Promise(res => setTimeout(res, 400));
    const link = document.getElementById('mgr-invite-link-display').textContent;
    const m = link.match(/manager_invite=([^&]+)/);
    return { link, code: m && decodeURIComponent(m[1]),
      invites: Object.keys(window.__store).filter(k => k.includes('/invites/')).length };
  });
  expect(invite.link).toContain('manager_invite=');
  expect(invite.code).toBeTruthy();
  expect(invite.invites).toBe(1);
  const snap = await W.snapshotServer(owner.page);
  await owner.context.close();

  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap);
  const claimed = await mgr.page.evaluate(async ({ inviteCode, event }) => {
    mpCurrentUser = { uid: 'sim-manager-new', isAnonymous: false, email: 'new-mgr@sim.test', displayName: 'מנהל חדש' };
    DB.currentUser = { name: 'מנהל חדש', email: 'new-mgr@sim.test', uid: 'sim-manager-new', role: 'guest' };
    S.isGuest = false;
    S.ev = JSON.parse(JSON.stringify(event));
    window.__eventDoc = JSON.parse(JSON.stringify(event));
    const ok = await claimManagerInvite(inviteCode, event.code);
    const invitesBefore = Object.keys(window.__store).filter(k => k.includes('/invites/')).length;
    createManagerInviteUI(); // מנהל לא יוצר הזמנת מנהל נוסף
    await new Promise(res => setTimeout(res, 200));
    nav('download');
    return {
      ok, role: currentEventRole(), canOperate: canOperateEvent(), canOwn: canOwnEvent(),
      screenAfterDownload: S.cur,
      invitesBefore,
      invitesAfter: Object.keys(window.__store).filter(k => k.includes('/invites/')).length,
      record: window.__store['events/' + event.code + '/managers/sim-manager-new'],
    };
  }, { inviteCode: invite.code, event: active });
  expect(claimed.ok).toBe(true);
  expect(claimed.role).toBe('manager');
  expect(claimed.canOperate).toBe(true);
  expect(claimed.canOwn).toBe(false);
  expect(claimed.screenAfterDownload).not.toBe('download');
  expect(claimed.invitesAfter).toBe(claimed.invitesBefore);
  expect(claimed.record.active).toBe(true);
  const snap2 = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  // אותו קישור לא עובד לאדם שני
  const other = await W.openActor(browser);
  await W.restoreServer(other.page, snap2);
  const second = await other.page.evaluate(async ({ inviteCode, event }) => {
    mpCurrentUser = { uid: 'sim-other', isAnonymous: false, email: 'other@sim.test', displayName: 'אחר' };
    DB.currentUser = { name: 'אחר', email: 'other@sim.test', uid: 'sim-other', role: 'guest' };
    S.ev = JSON.parse(JSON.stringify(event));
    window.__eventDoc = JSON.parse(JSON.stringify(event));
    return claimManagerInvite(inviteCode, event.code);
  }, { inviteCode: invite.code, event: active });
  expect(second).toBe(false);
  await other.context.close();

  // בעלים מבטל את ההרשאה
  const owner2 = await W.openActor(browser);
  await W.restoreServer(owner2.page, snap2);
  await W.enterAs(owner2.page, 'owner', active);
  const revoked = await owner2.page.evaluate(async (code) => {
    await revokeEventManager('sim-manager-new');
    return window.__store['events/' + code + '/managers/sim-manager-new'].active;
  }, active.code);
  expect(revoked).toBe(false);
  await owner2.context.close();
});

test('WORLD-15: שם וטלפון חובה — בלי שם או בלי טלפון תקין אין מצלמה', async ({ browser }) => {
  const cases = [
    { name: '', phone: '050-9999999' },
    { name: 'אורח בלי טלפון', phone: '' },
    { name: 'אורח טלפון קצר', phone: '123' },
  ];
  for (const c of cases) {
    const guest = await W.openActor(browser);
    const { active } = await W.seedWorld(guest.page);
    await guest.page.evaluate((code) => {
      history.replaceState({}, '', './?code=' + code);
      handleDeepLink();
    }, active.code);
    await guest.page.waitForFunction(() => S.cur === 'welcome' && S.isGuest === true);
    if (c.name) await guest.page.fill('#wlc-guest-name', c.name);
    if (c.phone) await guest.page.fill('#wlc-guest-phone', c.phone);
    await guest.page.evaluate(() => startPhotographing());
    await guest.page.waitForTimeout(300);
    const r = await guest.page.evaluate(() => ({
      cur: S.cur, err: document.getElementById('wlc-err').textContent,
    }));
    expect(r.cur).toBe('welcome');
    expect(r.err).toMatch(/שם|טלפון/);
    await guest.context.close();
  }
});

test('WORLD-16: סיום לפי שעון — אורח ומנהל לא מצלמים עוד, בעלים רואה ומוריד', async ({ browser }) => {
  const guest = await W.openActor(browser);
  const { active, ended } = await W.seedWorld(guest.page);
  await W.enterAs(guest.page, 'guest', active);
  const during = await guest.page.evaluate(() => canCaptureNow());
  expect(during).toBe(true);
  await guest.page.evaluate((ev) => {
    S.ev = JSON.parse(JSON.stringify(ev));
    window.__photosDocs = [];
  }, ended);
  const after = await guest.page.evaluate(async (pixel) => {
    const can = canCaptureNow();
    await uploadPhoto(pixel, { uploaderName: 'אורח מאחר', captureId: 'too-late-1' });
    return { can, photos: (window.__photosDocs || []).length };
  }, W.PIXEL);
  expect(after.can).toBe(false);
  expect(after.photos).toBe(0);
  await guest.context.close();

  const mgr = await W.openActor(browser);
  await W.seedWorld(mgr.page);
  await W.enterAs(mgr.page, 'manager', ended);
  expect(await mgr.page.evaluate(() => canCaptureNow())).toBe(false);
  await mgr.context.close();

  const owner = await W.openActor(browser);
  await W.seedWorld(owner.page);
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'end-dl-1' })]);
  await W.enterAs(owner.page, 'owner', ended);
  const o = await owner.page.evaluate(async () => {
    nav('gallery');
    await new Promise(res => setTimeout(res, 300));
    const shown = document.querySelectorAll('#s-gallery img').length;
    nav('download');
    renderDL();
    window.__saveAs = 0;
    await doDL();
    const endButtons = [...document.querySelectorAll('button')]
      .filter(b => /סיום אירוע|סיים אירוע|סגור אירוע/.test(b.textContent)).length;
    return { shown, saveAs: window.__saveAs, endButtons, ownerCanCapture: canCaptureNow() };
  });
  expect(o.shown).toBeGreaterThanOrEqual(1);
  expect(o.saveAs).toBe(1);
  // פער מתועד: אין כפתור סיום ידני, הסיום רק לפי שעון + שעתיים גרייס.
  expect(o.endButtons).toBe(0);
  await owner.context.close();
});

test('WORLD-17: הקרנה באולם — הפעלה, השהיה לשומר מסך, חזרה להקרנה', async ({ browser }) => {
  test.setTimeout(90000);
  const hall = await W.openActor(browser, { viewport: { width: 1280, height: 720 } });
  const { active } = await W.seedWorld(hall.page);
  await hall.page.evaluate((ps) => {
    window.__photosDocs = ps;
    const ev = window.__store['events/EVWORLD1'];
    ev.projectionActive = true;
    window.__eventDoc = JSON.parse(JSON.stringify(ev));
    startCleanProjection('EVWORLD1', ev.name, ev.type);
  }, [W.makePhoto({ id: 'hall-1' }), W.makePhoto({ id: 'hall-2' })]);
  await hall.page.waitForFunction(() =>
    document.getElementById('projection-screen').style.display !== 'none' &&
    document.getElementById('proj-screensaver').style.display === 'none' &&
    document.querySelectorAll('#proj-grid > div').length > 0, null, { timeout: 15000 });

  // בעלים משהה מהמכשיר שלו — בשרת projectionActive=false
  await hall.page.evaluate(() => {
    window.__store['events/EVWORLD1'].projectionActive = false;
  });
  await hall.page.waitForFunction(() =>
    document.getElementById('proj-screensaver').style.display !== 'none',
    null, { timeout: 15000 });

  // בעלים מחזיר הקרנה — האולם חוזר לתמונות בלי תמונה חדשה
  await hall.page.evaluate(() => {
    window.__store['events/EVWORLD1'].projectionActive = true;
  });
  await hall.page.waitForFunction(() =>
    document.getElementById('proj-screensaver').style.display === 'none' &&
    document.querySelectorAll('#proj-grid img').length > 0,
    null, { timeout: 20000 });
  await hall.context.close();
});

test('WORLD-18: הורדת גלריה לבעלים כ-ZIP, סינון וידאו, אחסון מציג ענן', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, [
    W.makePhoto({ id: 'zip-1' }),
    W.makePhoto({ id: 'zip-2' }),
    W.makePhoto({ id: 'zip-vid', type: 'video' }),
  ]);
  await W.enterAs(owner.page, 'owner', active);
  const r = await owner.page.evaluate(async () => {
    nav('storage');
    await new Promise(res => setTimeout(res, 200));
    const storageText = document.getElementById('stor-body').textContent;
    nav('download');
    renderDL();
    const dlText = document.getElementById('dl-body').textContent;
    window.__saveAs = 0;
    S.dlWhat = 'הכל';
    await doDL();
    const afterAll = window.__saveAs;
    S.dlWhat = 'סרטונים בלבד';
    renderDL();
    await doDL();
    return { storageText, dlText, afterAll, afterVideos: window.__saveAs };
  });
  expect(r.storageText).toContain('owner-cloud');
  expect(r.afterAll).toBe(1);
  expect(r.afterVideos).toBe(2);
  // יעדי ייצוא מוצגים, אבל בכנות: ZIP למכשיר ואז העלאה לענן,
  // בלי הבטחת חיבור ישיר.
  expect(r.dlText).toMatch(/Google Drive/);
  expect(r.dlText).toMatch(/אחסון נייד/);
  expect(owner.errors).toEqual([]);
  await owner.context.close();
});

test('WORLD-19: מלאי מלא — מסכים, כפתורים, שדות וקישורים באפליקציה ובדשבורד', async ({ browser }) => {
  const app = await W.openActor(browser);
  const inv = await app.page.evaluate(() => {
    const els = [...document.querySelectorAll('button,a,input,select,textarea')];
    const broken = els.filter(el => {
      const h = el.getAttribute('onclick') || el.getAttribute('onchange') || el.getAttribute('oninput') || '';
      const fn = (h.match(/^([A-Za-z_$][\w$]*)\s*\(/) || [])[1];
      return fn && typeof window[fn] !== 'function';
    }).map(el => el.id || el.textContent.trim().slice(0, 30));
    return {
      screens: [...document.querySelectorAll('.screen')].map(s => s.id.replace('s-', '')).sort(),
      buttons: document.querySelectorAll('button').length,
      inputs: document.querySelectorAll('input').length,
      selects: document.querySelectorAll('select').length,
      links: document.querySelectorAll('a').length,
      broken,
      dashboardHint: /דשבורד|מנהל מערכת|admin\.html/.test(document.body.innerHTML),
    };
  });
  console.log('APP INVENTORY', JSON.stringify(inv));
  expect(inv.screens).toEqual([
    'ai_package', 'album', 'camera', 'clip', 'cloud', 'create', 'download',
    'edit_event', 'filter', 'gallery', 'guest', 'guests', 'home', 'live', 'login',
    'manager_dashboard', 'manager_entry', 'package', 'payment', 'register',
    'scenarios', 'share', 'storage', 'welcome',
  ]);
  expect(inv.buttons).toBeGreaterThanOrEqual(120);
  expect(inv.inputs).toBeGreaterThanOrEqual(45);
  expect(inv.broken).toEqual([]);
  expect(inv.dashboardHint).toBe(false);

  await app.page.goto('./admin.html', { waitUntil: 'domcontentloaded' });
  await app.page.waitForFunction(() => typeof window.admTab === 'function');
  const dash = await app.page.evaluate(async () => {
    const els = [...document.querySelectorAll('button,a,input,select,[onclick]')];
    const broken = els.filter(el => {
      const h = el.getAttribute('onclick') || '';
      const fn = (h.match(/^([A-Za-z_$][\w$]*)\s*\(/) || [])[1];
      return fn && typeof window[fn] !== 'function';
    }).length;
    mpCurrentUser = { uid: 'admin1', isAnonymous: false, email: 'admin@sim.test' };
    window.__store = { 'admins/admin1': { active: true } };
    const verified = await verifyAdminAccess(mpCurrentUser);
    if (verified) activateAdminSession();
    document.getElementById('adm-login-view').style.display = 'none';
    document.getElementById('adm-dash').style.display = 'flex';
    const tabs = {};
    for (const t of ['events', 'clients', 'revenue', 'storage', 'alerts', 'reports', 'settings', 'links']) {
      try { await admTab(t, null); tabs[t] = document.getElementById('adm-body').textContent.length > 0; }
      catch (e) { tabs[t] = false; }
    }
    return {
      buttons: document.querySelectorAll('button').length,
      inputs: document.querySelectorAll('input').length,
      broken, verified, tabs,
    };
  });
  console.log('DASHBOARD INVENTORY', JSON.stringify(dash));
  expect(dash.broken).toBe(0);
  expect(dash.verified).toBe(true);
  expect(Object.values(dash.tabs).every(Boolean)).toBe(true);
  await app.context.close();
});


// ── טלפון חד־ערכי + ייצוא (דרישות עוזי 2026-12-30) ──────────────────────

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

test('WORLD-20: קישור נקשר לטלפון אחד — אותו מספר ממכשיר אחר נדחה, מספר אחר נכנס', async ({ browser }) => {
  const g1 = await guestEnter(browser, null, { name: 'אורחת ראשונה', phone: '050-1111111', uid: 'guest-device-1' });
  expect(await g1.page.evaluate(() => S.cur)).toBe('camera');
  const snap = await W.snapshotServer(g1.page);
  const passKeys = Object.keys(snap.store).filter(k => k.includes('/guestPhones/'));
  expect(passKeys.length).toBe(1);
  expect(JSON.stringify(snap.store)).not.toContain('0501111111');
  await g1.context.close();

  // אותו טלפון, מכשיר אחר (uid אחר) — נדחה, גם בפורמט +972
  const g2 = await guestEnter(browser, snap, { name: 'מתחזה', phone: '+972-50-1111111', uid: 'guest-device-2' });
  const r2 = await g2.page.evaluate(() => ({
    cur: S.cur, err: document.getElementById('wlc-err').textContent,
  }));
  expect(r2.cur).toBe('welcome');
  expect(r2.err).toContain('כבר קשור');
  await g2.context.close();

  // אורח אחר עם מספר אחר מאותו קישור משותף — נכנס כרגיל
  const g3 = await guestEnter(browser, snap, { name: 'אורח אחר', phone: '050-2222222', uid: 'guest-device-3' });
  expect(await g3.page.evaluate(() => S.cur)).toBe('camera');
  await g3.context.close();
});

test('WORLD-21: אותו מכשיר לא מחליף טלפון לאותו אירוע', async ({ browser }) => {
  const guest = await guestEnter(browser, null, { name: 'אורח קבוע', phone: '050-3333333', uid: 'guest-device-9' });
  expect(await guest.page.evaluate(() => S.cur)).toBe('camera');
  const r = await guest.page.evaluate(async () => {
    nav('welcome');
    document.getElementById('wlc-guest-name').value = 'אורח קבוע';
    document.getElementById('wlc-guest-phone').value = '050-4444444';
    await startPhotographing();
    return { cur: S.cur, err: document.getElementById('wlc-err').textContent, phone: S.guestPhone };
  });
  expect(r.cur).toBe('welcome');
  expect(r.err).toContain('כבר קשורים למספר טלפון אחר');
  expect(r.phone).toBe('0503333333');
  await guest.context.close();
});

test('WORLD-22: שם המצלם מופיע בהקרנה ליד התמונה', async ({ browser }) => {
  const screen = await W.openActor(browser, { viewport: { width: 1280, height: 720 } });
  await W.seedWorld(screen.page);
  const text = await screen.page.evaluate(async (photo) => {
    document.body.insertAdjacentHTML('beforeend',
      '<div id="proj-cell-0" style="position:relative;width:400px;height:300px;"></div>');
    projAllPhotos = [photo];
    projRotation = [photo];
    cellIndices = [0];
    updateCell(0, { accent: '#00FF88', accent2: '#fff', overlay: 'transparent' }, 'חתונה');
    await new Promise(res => setTimeout(res, 900));
    return document.getElementById('proj-cell-0').textContent;
  }, W.makePhoto({ id: 'proj-name-1', uploaderName: 'נויה המצלמת' }));
  expect(text).toContain('נויה המצלמת');
  await screen.context.close();
});

test('WORLD-23: מודל בתשלום — חלון 30 יום, הורדה מלאה, לחיץ אישור עם אזהרת מחיקה', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const paid = W.makeEvent({ paid: true, pilot: false, freePlan: false, storage: null, date: W.isoDaysFromNow(0) });
  await W.seedWorld(owner.page, { active: paid });
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, [
    W.makePhoto({ id: 'exp-1' }), W.makePhoto({ id: 'exp-2' }),
  ]);
  await W.enterAs(owner.page, 'owner', paid);
  const r = await owner.page.evaluate(async () => {
    const st = exportWindowState();
    nav('download');
    renderDL();
    const before = document.getElementById('dl-body').textContent;
    const ackDisabledBefore = document.getElementById('dl-ack-btn').disabled;
    window.__saveAs = 0;
    S.dlWhat = 'הכל'; S.dlDest = 'gdrive';
    const dl = await doDL();
    const after = document.getElementById('dl-body').textContent;
    const ackDisabledAfter = document.getElementById('dl-ack-btn').disabled;
    const acked = await ackExportDownload();
    const stored = window.__store['events/' + S.ev.code] || {};
    return { mode: st.mode, daysLeft: st.daysLeft, expired: st.expired, before, after,
      ackDisabledBefore, ackDisabledAfter, dl, saveAs: window.__saveAs,
      opened: window.__opened.slice(), acked,
      exportAckAt: S.ev.exportAckAt, storedAck: stored.exportAckAt,
      dest: S.ev.exportAckDestination };
  });
  expect(r.mode).toBe('paid');
  expect(r.daysLeft).toBeGreaterThanOrEqual(29);
  expect(r.daysLeft).toBeLessThanOrEqual(30);
  expect(r.expired).toBe(false);
  expect(r.before).toContain('30 יום ממועד האירוע');
  expect(r.before).toContain('הגלריה תימחק מהענן של Momenpix');
  expect(r.ackDisabledBefore).toBe(true);
  expect(r.dl.ok).toBe(true);
  expect(r.saveAs).toBe(1);
  expect(r.opened.join(' ')).toMatch(/drive\.google\.com/);
  expect(r.ackDisabledAfter).toBe(false);
  expect(r.acked).toBe(true);
  expect(r.exportAckAt).toBeTruthy();
  expect(r.storedAck).toBe(r.exportAckAt);
  expect(r.dest).toBe('gdrive');
  expect(owner.errors).toEqual([]);
  await owner.context.close();
});

test('WORLD-24: מודל בתשלום אחרי 30 יום — הורדה חסומה; פיילוט בענן בעלים בלי הגבלה', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const paidOld = W.makeEvent({ paid: true, pilot: false, freePlan: false, storage: null, date: W.isoDaysFromNow(-40) });
  await W.seedWorld(owner.page, { active: paidOld });
  await owner.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'old-1' })]);
  await W.enterAs(owner.page, 'owner', paidOld);
  const expired = await owner.page.evaluate(async () => {
    nav('download');
    renderDL();
    window.__saveAs = 0;
    const dl = await doDL();
    return { st: exportWindowState(), text: document.getElementById('dl-body').textContent,
      dl, saveAs: window.__saveAs, hasBtn: !!document.getElementById('dl-btn') };
  });
  expect(expired.st.expired).toBe(true);
  expect(expired.text).toContain('חלון 30 הימים');
  expect(expired.dl.ok).toBe(false);
  expect(expired.saveAs).toBe(0);
  expect(expired.hasBtn).toBe(false);
  await owner.context.close();

  const pilotOwner = await W.openActor(browser);
  const pilotOld = W.makeEvent({ paid: false, pilot: true, date: W.isoDaysFromNow(-40) });
  await W.seedWorld(pilotOwner.page, { active: pilotOld });
  await pilotOwner.page.evaluate((ps) => { window.__photosDocs = ps; }, [W.makePhoto({ id: 'pilot-old-1' })]);
  await W.enterAs(pilotOwner.page, 'owner', pilotOld);
  const pilot = await pilotOwner.page.evaluate(async () => {
    nav('download');
    renderDL();
    const text = document.getElementById('dl-body').textContent;
    window.__saveAs = 0;
    S.dlWhat = 'הכל'; S.dlDest = 'local';
    const dl = await doDL();
    const acked = await ackExportDownload();
    return { st: exportWindowState(), text, dl, saveAs: window.__saveAs, acked };
  });
  expect(pilot.st.mode).toBe('pilot');
  expect(pilot.st.expired).toBe(false);
  expect(pilot.st.daysLeft).toBeNull();
  expect(pilot.text).toContain('אין הגבלת זמן');
  expect(pilot.dl.ok).toBe(true);
  expect(pilot.saveAs).toBe(1);
  expect(pilot.acked).toBe(true);
  await pilotOwner.context.close();
});

test('WORLD-25: בעלים מאפס קישור טלפון, האורח נכנס שוב מאותו מספר במכשיר חדש', async ({ browser }) => {
  const g1 = await guestEnter(browser, null, { name: 'אורח מחליף מכשיר', phone: '050-5555555', uid: 'guest-old-device' });
  expect(await g1.page.evaluate(() => S.cur)).toBe('camera');
  const snap = await W.snapshotServer(g1.page);
  await g1.context.close();

  const owner = await W.openActor(browser);
  await W.restoreServer(owner.page, snap);
  const { active } = await W.seedWorld(owner.page);
  await W.restoreServer(owner.page, snap);
  await W.enterAs(owner.page, 'owner', active);
  const reset = await owner.page.evaluate(async () => {
    nav('storage');
    await new Promise(res => setTimeout(res, 200));
    document.getElementById('guest-reset-phone').value = '050-5555555';
    const ok = await resetGuestPhoneBinding();
    return { ok, keys: Object.keys(window.__store).filter(k => k.includes('/guest') || k.includes('/approvedGuests/')) };
  });
  expect(reset.ok).toBe(true);
  // האיפוס מוחק קישור מכשיר בלבד; המספר נשאר ברשימת המורשים
  expect(reset.keys.filter(k => k.includes('/guestPhones/') || k.includes('/guestUids/'))).toEqual([]);
  expect(reset.keys.some(k => k.includes('/approvedGuests/'))).toBe(true);
  const snap2 = await W.snapshotServer(owner.page);
  await owner.context.close();

  const g2 = await guestEnter(browser, snap2, { name: 'אורח מחליף מכשיר', phone: '050-5555555', uid: 'guest-new-device' });
  expect(await g2.page.evaluate(() => S.cur)).toBe('camera');
  await g2.context.close();
});


// ── רשימת מוזמנים מורשים לפי טלפון (דרישת עוזי 2026-12-30) ─────────────

test('WORLD-26: מספר לא ברשימה נדחה בלי מצלמה, גם עם קישור תקין', async ({ browser }) => {
  const guest = await guestEnter(browser, null, { name: 'לא מוזמן', phone: '050-9999999', uid: 'guest-unapproved' });
  const r = await guest.page.evaluate(() => ({
    cur: S.cur, err: document.getElementById('wlc-err').textContent,
    passes: Object.keys(window.__store).filter(k => k.includes('/guestPhones/')).length,
    navGuests: (nav('guests'), S.cur),
  }));
  expect(r.cur).toBe('welcome');
  expect(r.err).toContain('לא נמצא ברשימת המוזמנים המורשים');
  expect(r.passes).toBe(0);
  expect(r.navGuests).not.toBe('guests'); // אורח לא רואה את הרשימה
  await guest.context.close();
});

test('WORLD-27: מנהל מוסיף מוזמן בלייב באמצע אירוע, האורח נכנס ומצלם', async ({ browser }) => {
  const mgr = await W.openActor(browser);
  const { active } = await W.seedWorld(mgr.page);
  await W.enterAs(mgr.page, 'manager', active);
  const added = await mgr.page.evaluate(async () => {
    nav('guests');
    await new Promise(res => setTimeout(res, 300));
    document.getElementById('approved-guest-label').value = 'דנה המאוחרת';
    document.getElementById('approved-guest-phone').value = '050-9999999';
    const ok = await addApprovedGuest();
    await new Promise(res => setTimeout(res, 300));
    const list = document.getElementById('approved-guests-list').textContent;
    nav('download');
    return { ok, list, screenAfterDownload: S.cur, canOwn: canOwnEvent(),
      rawStored: JSON.stringify(window.__store).includes('0509999999') };
  });
  expect(added.ok).toBe(true);
  expect(added.list).toContain('דנה המאוחרת');
  expect(added.list).toContain('9999');
  expect(added.list).toContain('נוסף על ידי מנהל האירוע');
  expect(added.rawStored).toBe(false); // רק גיבוב + סיומת
  expect(added.canOwn).toBe(false);
  expect(added.screenAfterDownload).not.toBe('download'); // מנהל עדיין לא מוריד
  const snap = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  const guest = await guestEnter(browser, snap, { name: 'דנה המאוחרת', phone: '050-9999999', uid: 'guest-late' });
  expect(await guest.page.evaluate(() => S.cur)).toBe('camera');
  await guest.context.close();
});

test('WORLD-28: מנהל מסיר באמצע אירוע — אורח מחובר נחסם מצילום נוסף', async ({ browser }) => {
  const guest = await guestEnter(browser, null, { name: 'אורח שיוסר', phone: '050-1111111', uid: 'guest-removed' });
  expect(await guest.page.evaluate(() => S.cur)).toBe('camera');
  const snap = await W.snapshotServer(guest.page);

  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap);
  const { active } = await W.seedWorld(mgr.page);
  await W.restoreServer(mgr.page, snap);
  await W.enterAs(mgr.page, 'manager', active);
  const removed = await mgr.page.evaluate(async () => {
    nav('guests');
    const ok = await removeApprovedGuest('050-1111111');
    return { ok, keys: Object.keys(window.__store).filter(k => k.includes('/approvedGuests/') || k.includes('/guest')) };
  });
  expect(removed.ok).toBe(true);
  expect(removed.keys.some(k => k.includes('/guestPhones/'))).toBe(false);
  const snap2 = await W.snapshotServer(mgr.page);
  await mgr.context.close();
  await guest.context.close();

  // אותו אורח, מכשיר עם קישור קודם, מנסה לצלם/להעלות אחרי ההסרה
  const back = await W.openActor(browser);
  await W.restoreServer(back.page, snap2);
  await W.enterAs(back.page, 'guest', active);
  const r = await back.page.evaluate(async (pixel) => {
    mpCurrentUser = { uid: 'guest-removed', isAnonymous: true };
    S.guestName = 'אורח שיוסר'; S.guestPhone = '0501111111'; S.cur = 'camera';
    localStorage.setItem('mp_guest_phone', '0501111111');
    const still = await checkGuestStillApproved();
    const before = (window.__photosDocs || []).length;
    await uploadPhoto(pixel, { uploaderName: 'אורח שיוסר', captureId: 'after-removal' });
    return { still, cur: S.cur, revoked: !!S._guestRevoked,
      uploaded: (window.__photosDocs || []).length > before };
  }, W.PIXEL);
  expect(r.still).toBe(false);
  expect(r.revoked).toBe(true);
  expect(r.cur).toBe('welcome');
  expect(r.uploaded).toBe(false);
  await back.context.close();

  // וכניסה חדשה עם אותו מספר נדחית
  const again = await guestEnter(browser, snap2, { name: 'אורח שיוסר', phone: '050-1111111', uid: 'guest-removed-2' });
  const r2 = await again.page.evaluate(() => ({ cur: S.cur, err: document.getElementById('wlc-err').textContent }));
  expect(r2.cur).toBe('welcome');
  expect(r2.err).toContain('לא נמצא ברשימת המוזמנים המורשים');
  await again.context.close();
});

test('WORLD-29: בעלים מוסיף ומסיר, מנהל מאפס מכשיר בלי להסיר מהרשימה', async ({ browser }) => {
  const owner = await W.openActor(browser);
  const { active } = await W.seedWorld(owner.page);
  await W.enterAs(owner.page, 'owner', active);
  const r = await owner.page.evaluate(async () => {
    nav('guests');
    const addOk = await addApprovedGuest('050-9999999', 'מוזמן הבעלים');
    const removeOk = await removeApprovedGuest('050-9999999');
    const approvedAfter = Object.keys(window.__store).filter(k => k.includes('/approvedGuests/')).length;
    return { addOk, removeOk, approvedAfter };
  });
  expect(r.addOk).toBe(true);
  expect(r.removeOk).toBe(true);
  expect(r.approvedAfter).toBe(5); // חמשת ברירות המחדל של העולם
  const snap = await W.snapshotServer(owner.page);
  await owner.context.close();

  // אורח מאושר נקשר למכשיר, מנהל מאפס, אותו מספר נכנס ממכשיר חדש
  const g1 = await guestEnter(browser, snap, { name: 'מחליף מכשיר', phone: '050-2222222', uid: 'guest-dev-a' });
  expect(await g1.page.evaluate(() => S.cur)).toBe('camera');
  const snap2 = await W.snapshotServer(g1.page);
  await g1.context.close();

  const mgr = await W.openActor(browser);
  await W.restoreServer(mgr.page, snap2);
  await W.enterAs(mgr.page, 'manager', active);
  const reset = await mgr.page.evaluate(async () => {
    nav('guests');
    const ok = await resetApprovedGuestBinding('050-2222222');
    return { ok,
      passes: Object.keys(window.__store).filter(k => k.includes('/guestPhones/')).length,
      approved: Object.keys(window.__store).filter(k => k.includes('/approvedGuests/')).length };
  });
  expect(reset.ok).toBe(true);
  expect(reset.passes).toBe(0);
  expect(reset.approved).toBe(5); // עדיין מאושר
  const snap3 = await W.snapshotServer(mgr.page);
  await mgr.context.close();

  const g2 = await guestEnter(browser, snap3, { name: 'מחליף מכשיר', phone: '050-2222222', uid: 'guest-dev-b' });
  expect(await g2.page.evaluate(() => S.cur)).toBe('camera');
  await g2.context.close();
});

// ── מנהלי אירוע: סימולציה מלאה (דרישת עוזי 2026-12-30) ───────────────────
// בעלים מגדיר מנהל אחד או שניים. כל מנהל נרשם בחשבון נפרד, תובע הזמנה
// חד-פעמית, מוסיף/מסיר מוזמנים בלייב ומנהל הקרנה, בלי הרשאות בעלים.

async function clearSeededManager(page, code) {
  await page.evaluate((c) => {
    delete window.__store['events/' + c + '/managers/sim-manager'];
  }, code);
}

async function ownerCreatesInvite(browser, snap, event) {
  const owner = await W.openActor(browser);
  let active = event;
  if (snap) await W.restoreServer(owner.page, snap);
  else {
    const seeded = await W.seedWorld(owner.page);
    active = seeded.active;
    await clearSeededManager(owner.page, active.code);
  }
  await W.enterAs(owner.page, 'owner', active);
  await owner.page.evaluate(() => { nav('share'); showManagerInviteUI(); createManagerInviteUI(); });
  await owner.page.waitForFunction(() =>
    document.getElementById('mgr-invite-link-display').textContent.includes('manager_invite='));
  const link = await owner.page.evaluate(() =>
    document.getElementById('mgr-invite-link-display').textContent);
  const inviteCode = decodeURIComponent(link.match(/manager_invite=([^&]+)/)[1]);
  const outSnap = await W.snapshotServer(owner.page);
  const errors = owner.errors.slice();
  await owner.context.close();
  return { active, inviteCode, link, snap: outSnap, errors };
}

async function managerOpensInvite(browser, snap, { name, email, inviteCode, eventCode, expectSuccess = true }) {
  const actor = await W.openActor(browser, {
    path: './?manager_invite=' + encodeURIComponent(inviteCode) + '&ev=' + encodeURIComponent(eventCode),
  });
  await W.restoreServer(actor.page, snap);
  await actor.page.waitForFunction(() => S.cur === 'manager_entry', null, { timeout: 10000 });
  await actor.page.fill('#mgr-email', email);
  await actor.page.fill('#mgr-pass', 'secret1');
  await actor.page.evaluate(() => managerRegister());
  await actor.page.fill('#mgr-reg-name', name);
  await actor.page.getByRole('button', { name: /צור חשבון והמשך/ }).click();
  await expect(actor.page.locator('#mgr-confirm-card')).toBeVisible();
  await actor.page.getByTestId('btn-confirm-manager').click();
  if (expectSuccess) {
    await actor.page.waitForFunction(() => S.cur === 'manager_dashboard', null, { timeout: 10000 });
  } else {
    await actor.page.waitForTimeout(700);
  }
  const info = await actor.page.evaluate((code) => ({
    uid: mpCurrentUser && mpCurrentUser.uid,
    email: mpCurrentUser && mpCurrentUser.email,
    screen: S.cur, role: currentEventRole(),
    canOperate: canOperateEvent(), canOwn: canOwnEvent(),
    managers: Object.keys(window.__store)
      .filter(k => k.startsWith('events/' + code + '/managers/'))
      .map(k => window.__store[k]),
    invites: Object.keys(window.__store)
      .filter(k => k.startsWith('events/' + code + '/invites/'))
      .map(k => window.__store[k]),
  }), eventCode);
  return { actor, info, snap: await W.snapshotServer(actor.page) };
}

async function enterClaimedManager(browser, snap, mgr, event) {
  const actor = await W.openActor(browser);
  await W.restoreServer(actor.page, snap);
  const info = await actor.page.evaluate(async ({ mgr, code }) => {
    const user = { uid: mgr.uid, email: mgr.email, displayName: mgr.name, isAnonymous: false };
    auth.currentUser = user;
    mpCurrentUser = user;
    DB.currentUser = { name: mgr.name, email: mgr.email, uid: mgr.uid, role: 'manager' };
    S.isGuest = false;
    const hydrated = await hydrateEvFromFirestore(code);
    return { hydrated: hydrated.ok, role: currentEventRole(),
      isManager: isManagerSession(), canOperate: canOperateEvent(), canOwn: canOwnEvent() };
  }, { mgr, code: event.code });
  return { actor, info };
}

async function setupTwoManagers(browser) {
  const first = await ownerCreatesInvite(browser, null, null);
  const mgr1 = { name: 'מנהל ראשון', email: 'mgr1@sim.test' };
  const claimed1 = await managerOpensInvite(browser, first.snap, {
    ...mgr1, inviteCode: first.inviteCode, eventCode: first.active.code,
  });
  mgr1.uid = claimed1.info.uid;
  await claimed1.actor.context.close();

  const second = await ownerCreatesInvite(browser, claimed1.snap, first.active);
  const mgr2 = { name: 'מנהלת שנייה', email: 'mgr2@sim.test' };
  const claimed2 = await managerOpensInvite(browser, second.snap, {
    ...mgr2, inviteCode: second.inviteCode, eventCode: first.active.code,
  });
  mgr2.uid = claimed2.info.uid;
  await claimed2.actor.context.close();
  return { active: first.active, mgr1, mgr2, snap: claimed2.snap,
    invite1: first.inviteCode, invite2: second.inviteCode };
}

test('WORLD-30: בעלים פותח אירוע, מזמין מנהל ראשון, אותו קישור נדחה לאדם שני', async ({ browser }) => {
  const owner = await W.openActor(browser);
  await owner.page.evaluate(() => {
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'owner@sim.test', displayName: 'בעל אירוע' };
    DB.currentUser = { name: 'בעל אירוע', email: 'owner@sim.test', uid: 'sim-owner', role: 'owner' };
    startNew();
  });
  await owner.page.fill('#c-name', 'אירוע מנהלים בסימולציה');
  await owner.page.fill('#c-date', W.isoDaysFromNow(0));
  await owner.page.fill('#c-start', '00:00');
  await owner.page.fill('#c-end', '23:59');
  await owner.page.fill('#c-o1n', 'בעל אירוע');
  await owner.page.fill('#c-o1p', '050-0000000');
  await owner.page.fill('#c-cloud-name', 'owner-cloud');
  await owner.page.fill('#c-upload-preset', 'owner-preset');
  await owner.page.fill('#c-cloud-folder', 'sim-event');
  await owner.page.evaluate(() => submitCreate());
  await owner.page.waitForFunction(() => S.cur === 'share');
  await owner.page.evaluate(() => { showManagerInviteUI(); createManagerInviteUI(); });
  await owner.page.waitForFunction(() =>
    document.getElementById('mgr-invite-link-display').textContent.includes('manager_invite='));
  const created = await owner.page.evaluate(() => {
    const link = document.getElementById('mgr-invite-link-display').textContent;
    return { code: S.ev.code, link,
      inviteCode: decodeURIComponent(link.match(/manager_invite=([^&]+)/)[1]),
      stored: window.__store['events/' + S.ev.code] };
  });
  expect(created.stored.ownerId).toBe('sim-owner');
  expect(created.stored.pilot).toBe(true);
  const snap = await W.snapshotServer(owner.page);
  await owner.context.close();

  const claimed = await managerOpensInvite(browser, snap, {
    name: 'מנהל ראשון', email: 'mgr1@sim.test',
    inviteCode: created.inviteCode, eventCode: created.code,
  });
  expect(claimed.info.screen).toBe('manager_dashboard');
  expect(claimed.info.role).toBe('manager');
  expect(claimed.info.canOperate).toBe(true);
  expect(claimed.info.canOwn).toBe(false);
  expect(claimed.info.uid).not.toBe('sim-owner');
  expect(claimed.info.managers).toHaveLength(1);
  expect(claimed.info.managers[0]).toMatchObject({ uid: claimed.info.uid, active: true, name: 'מנהל ראשון' });
  expect(claimed.info.invites[0]).toMatchObject({ claimed: true, claimedBy: claimed.info.uid });
  await claimed.actor.context.close();

  const secondPerson = await managerOpensInvite(browser, claimed.snap, {
    name: 'אדם שני', email: 'other@sim.test',
    inviteCode: created.inviteCode, eventCode: created.code, expectSuccess: false,
  });
  expect(secondPerson.info.screen).toBe('manager_entry');
  expect(secondPerson.info.role).not.toBe('manager');
  expect(secondPerson.info.canOperate).toBe(false);
  expect(secondPerson.info.managers).toHaveLength(1);
  expect(secondPerson.info.managers[0].uid).toBe(claimed.info.uid);
  expect(secondPerson.info.invites[0].claimedBy).toBe(claimed.info.uid);
  await secondPerson.actor.context.close();
});

test('WORLD-31: תקרה של שני מנהלים — הזמנה ותביעה שלישית נדחות, ביטול מפנה מקום', async ({ browser }) => {
  test.setTimeout(120000);
  const { active, mgr1, mgr2, snap } = await setupTwoManagers(browser);
  const activeManagers = Object.entries(snap.store)
    .filter(([k, v]) => k.startsWith('events/' + active.code + '/managers/') && v.active)
    .map(([, v]) => v);
  expect(activeManagers).toHaveLength(2);
  expect(activeManagers.map(m => m.uid).sort()).toEqual([mgr1.uid, mgr2.uid].sort());
  expect(activeManagers.map(m => m.name).sort()).toEqual(['מנהל ראשון', 'מנהלת שנייה'].sort());
  expect(snap.store['events/' + active.code].activeManagerCount).toBe(2);

  // הזמנה שלישית נדחית במסך, עם הודעה ברורה, ולא נוצר קישור חדש.
  const owner = await W.openActor(browser);
  await W.restoreServer(owner.page, snap);
  await W.enterAs(owner.page, 'owner', active);
  const rejectedInvite = await owner.page.evaluate(async () => {
    nav('share'); showManagerInviteUI();
    await new Promise(res => setTimeout(res, 300));
    const invitesBefore = Object.keys(window.__store).filter(k => k.includes('/invites/')).length;
    document.getElementById('mgr-invite-link-display').textContent = '';
    await createManagerInviteUI();
    await createManagerInvite();
    return {
      invitesBefore,
      invitesAfter: Object.keys(window.__store).filter(k => k.includes('/invites/')).length,
      status: document.getElementById('mgr-invite-status').textContent,
      link: document.getElementById('mgr-invite-link-display').textContent,
      panel: document.getElementById('mgr-list').textContent,
    };
  });
  expect(rejectedInvite.invitesAfter).toBe(rejectedInvite.invitesBefore);
  expect(rejectedInvite.status).toContain('כבר יש שני מנהלי אירוע פעילים');
  expect(rejectedInvite.link).not.toContain('manager_invite=');
  expect(rejectedInvite.panel).toContain('2 מתוך 2');

  // גם תביעה ישירה של הזמנה קיימת נדחית כשהתקרה מלאה.
  const directClaim = await owner.page.evaluate(async (code) => {
    window.__store['events/' + code + '/invites/MGR-THIRD'] = {
      code: 'MGR-THIRD', eventCode: code, createdBy: 'sim-owner', claimed: false,
      claimedBy: null, claimedAt: null,
      expiresAt: new Date(Date.now() + 86400000).toISOString() };
    mpCurrentUser = { uid: 'mgr-third-direct', isAnonymous: false, email: 'mgr3@sim.test', displayName: 'מנהל שלישי' };
    DB.currentUser = { name: 'מנהל שלישי', email: 'mgr3@sim.test' };
    const ok = await claimManagerInvite('MGR-THIRD', code);
    return { ok,
      record: !!window.__store['events/' + code + '/managers/mgr-third-direct'],
      inviteClaimed: window.__store['events/' + code + '/invites/MGR-THIRD'].claimed,
      count: window.__store['events/' + code].activeManagerCount };
  }, active.code);
  expect(directClaim).toEqual({ ok: false, record: false, inviteClaimed: false, count: 2 });
  const snapFull = await W.snapshotServer(owner.page);
  await owner.context.close();

  // ביטול מנהל אחד מפנה מקום, ואז הזמנה ותביעה חדשות מצליחות.
  const owner2 = await W.openActor(browser);
  await W.restoreServer(owner2.page, snapFull);
  await W.enterAs(owner2.page, 'owner', active);
  const afterRevoke = await owner2.page.evaluate(async ({ code, uid }) => {
    await revokeEventManager(uid);
    return { active: window.__store['events/' + code + '/managers/' + uid].active,
      count: window.__store['events/' + code].activeManagerCount };
  }, { code: active.code, uid: mgr1.uid });
  expect(afterRevoke).toEqual({ active: false, count: 1 });
  const snapFreed = await W.snapshotServer(owner2.page);
  await owner2.context.close();

  // ההזמנה השלישית שכבר קיימת נתבעת עכשיו בהצלחה, כי התפנה מקום.
  const mgr3 = await managerOpensInvite(browser, snapFreed, {
    name: 'מנהל שלישי', email: 'mgr3@sim.test',
    inviteCode: 'MGR-THIRD', eventCode: active.code,
  });
  const after = mgr3.info.managers.filter(m => m.active);
  expect(mgr3.info.screen).toBe('manager_dashboard');
  expect(after).toHaveLength(2);
  expect(after.map(m => m.uid).sort()).toEqual([mgr2.uid, mgr3.info.uid].sort());
  await mgr3.actor.context.close();
});

test('WORLD-32: שני המנהלים מוסיפים ומסירים מוזמנים בלייב, אורח מצלם ונחסם', async ({ browser }) => {
  test.setTimeout(120000);
  const { active, mgr1, mgr2, snap } = await setupTwoManagers(browser);

  // מנהל ראשון מוסיף מוזמן א׳ בלייב
  const m1 = await enterClaimedManager(browser, snap, mgr1, active);
  expect(m1.info).toMatchObject({ hydrated: true, role: 'manager', isManager: true });
  const addedA = await m1.actor.page.evaluate(async () => {
    nav('guests');
    return addApprovedGuest('050-9999999', 'מוזמן א');
  });
  expect(addedA).toBe(true);
  const snapA = await W.snapshotServer(m1.actor.page);
  await m1.actor.context.close();

  // מספר שלא נבחר נדחה גם עם קישור תקין
  const rejected = await guestEnter(browser, snapA,
    { name: 'לא נבחר', phone: '050-8888888', uid: 'guest-not-chosen' });
  const rejectedInfo = await rejected.page.evaluate(() => ({
    cur: S.cur, err: document.getElementById('wlc-err').textContent }));
  expect(rejectedInfo.cur).toBe('welcome');
  expect(rejectedInfo.err).toContain('לא נמצא ברשימת המוזמנים המורשים');
  await rejected.context.close();

  // מוזמן א׳ נכנס ומצלם
  const guestA = await guestEnter(browser, snapA,
    { name: 'מוזמן א', phone: '050-9999999', uid: 'guest-a-device' });
  expect(await guestA.page.evaluate(() => S.cur)).toBe('camera');
  await guestA.page.evaluate(async (pixel) => {
    await uploadPhoto(pixel, { uploaderName: 'מוזמן א', captureId: 'mgr-guest-a' });
    await processUploadQueue();
  }, W.PIXEL);
  await guestA.page.waitForFunction(() =>
    (window.__photosDocs || []).some(p => p.captureId === 'mgr-guest-a') ||
    (window.__savedDocs || []).some(d => JSON.stringify(d).includes('mgr-guest-a')));
  const snapGuestA = await W.snapshotServer(guestA.page);
  await guestA.context.close();

  // מנהלת שנייה מסירה את א׳ באמצע האירוע ומוסיפה את ב׳
  const m2 = await enterClaimedManager(browser, snapGuestA, mgr2, active);
  const m2Ops = await m2.actor.page.evaluate(async () => {
    nav('guests');
    const removed = await removeApprovedGuest('050-9999999');
    const added = await addApprovedGuest('050-7777777', 'מוזמנת ב');
    return { removed, added, role: currentEventRole() };
  });
  expect(m2Ops).toEqual({ removed: true, added: true, role: 'manager' });
  const snapB = await W.snapshotServer(m2.actor.page);
  await m2.actor.context.close();

  // א׳ שכבר היה מחובר נחסם מצילום נוסף
  const backA = await W.openActor(browser);
  await W.restoreServer(backA.page, snapB);
  await W.enterAs(backA.page, 'guest', active);
  const blockedA = await backA.page.evaluate(async (pixel) => {
    mpCurrentUser = { uid: 'guest-a-device', isAnonymous: true };
    S.guestName = 'מוזמן א'; S.guestPhone = '0509999999'; S.cur = 'camera';
    localStorage.setItem('mp_guest_phone', '0509999999');
    const still = await checkGuestStillApproved();
    const before = (window.__photosDocs || []).length;
    await uploadPhoto(pixel, { uploaderName: 'מוזמן א', captureId: 'mgr-guest-a-late' });
    return { still, cur: S.cur, uploaded: (window.__photosDocs || []).length > before };
  }, W.PIXEL);
  expect(blockedA).toEqual({ still: false, cur: 'welcome', uploaded: false });
  await backA.context.close();

  // מוזמנת ב׳ נכנסת מיד אחרי ההוספה של המנהלת השנייה
  const guestB = await guestEnter(browser, snapB,
    { name: 'מוזמנת ב', phone: '050-7777777', uid: 'guest-b-device' });
  expect(await guestB.page.evaluate(() => S.cur)).toBe('camera');
  const snapGuestB = await W.snapshotServer(guestB.page);
  await guestB.context.close();

  // מנהל ראשון מסיר את ב׳; כניסה חדשה שלה נדחית
  const m1Again = await enterClaimedManager(browser, snapGuestB, mgr1, active);
  expect(await m1Again.actor.page.evaluate(async () => {
    nav('guests');
    return removeApprovedGuest('050-7777777');
  })).toBe(true);
  const snapRemovedB = await W.snapshotServer(m1Again.actor.page);
  await m1Again.actor.context.close();

  const guestBAgain = await guestEnter(browser, snapRemovedB,
    { name: 'מוזמנת ב', phone: '050-7777777', uid: 'guest-b-device-2' });
  const againInfo = await guestBAgain.page.evaluate(() => ({
    cur: S.cur, err: document.getElementById('wlc-err').textContent }));
  expect(againInfo.cur).toBe('welcome');
  expect(againInfo.err).toContain('לא נמצא ברשימת המוזמנים המורשים');
  await guestBAgain.context.close();
});

test('WORLD-33: מנהלים שולטים בהקרנה ומסתירים, בלי הרשאות בעלים', async ({ browser }) => {
  test.setTimeout(120000);
  const { active, mgr1, mgr2, snap } = await setupTwoManagers(browser);
  snap.photos = [
    W.makePhoto({ id: 'mgr-sharp', uploaderName: 'מוזמן א' }),
    W.makePhoto({ id: 'mgr-hide', uploaderName: 'מוזמנת ב' }),
  ];

  const m1 = await enterClaimedManager(browser, snap, mgr1, active);
  const r1 = await m1.actor.page.evaluate(async ({ mgr2uid }) => {
    window.eventPhotos = window.eventPhotos || {};
    window.eventPhotos[S.ev.code] = (window.__photosDocs || []).map(p => ({ ...p }));
    nav('live');
    await toggleLive();
    const afterOn = { active: S.ev.projectionActive, live: S.liveActive,
      stored: window.__store['events/' + S.ev.code].projectionActive };
    const hiddenOk = await hideFromProjection('mgr-hide', 'בדיקת מנהל', true);
    const keptWhileHidden = filterProjPhotos(window.__photosDocs || []).map(p => p.id);
    await toggleLive(); // השהיה: האולם עובר לשומר מסך
    const afterPause = { active: S.ev.projectionActive, live: S.liveActive,
      stored: window.__store['events/' + S.ev.code].projectionActive,
      btn: document.getElementById('live-btn').textContent };
    await toggleLive(); // חזרה להקרנה
    const afterResume = { active: S.ev.projectionActive, live: S.liveActive };

    const invitesBefore = Object.keys(window.__store).filter(k => k.includes('/invites/')).length;
    createManagerInviteUI();
    createManagerInvite();
    await new Promise(res => setTimeout(res, 200));
    const invitesAfter = Object.keys(window.__store).filter(k => k.includes('/invites/')).length;

    const blockedScreens = {};
    for (const s of ['download', 'share', 'storage', 'payment', 'album', 'clip', 'scenarios', 'cloud', 'package']) {
      nav(s); blockedScreens[s] = S.cur;
    }
    window.__saveAs = 0;
    renderDL();
    const dl = await doDL();
    await revokeEventManager(mgr2uid);
    const mgr2StillActive = window.__store['events/' + S.ev.code + '/managers/' + mgr2uid].active;
    await deleteGalleryPhoto(0);
    const photosLeft = (window.eventPhotos[S.ev.code] || []).length;
    return { afterOn, hiddenOk, keptWhileHidden, afterPause, afterResume,
      invitesBefore, invitesAfter, blockedScreens, dl, saveAs: window.__saveAs,
      mgr2StillActive, photosLeft, role: currentEventRole(), canOwn: canOwnEvent() };
  }, { mgr2uid: mgr2.uid });
  expect(r1.afterOn).toEqual({ active: true, live: true, stored: true });
  expect(r1.hiddenOk).toBe(true);
  expect(r1.keptWhileHidden).toEqual(['mgr-sharp']);
  expect(r1.afterPause.active).toBe(false);
  expect(r1.afterPause.stored).toBe(false);
  expect(r1.afterPause.btn).toContain('הפעל הקרנה');
  expect(r1.afterResume).toEqual({ active: true, live: true });
  expect(r1.invitesAfter).toBe(r1.invitesBefore);
  for (const [screen, reached] of Object.entries(r1.blockedScreens)) {
    expect(reached, 'manager must not reach ' + screen).not.toBe(screen);
  }
  expect(r1.dl.ok).toBe(false);
  expect(r1.saveAs).toBe(0);
  expect(r1.mgr2StillActive).toBe(true);
  expect(r1.photosLeft).toBe(2);
  expect(r1.role).toBe('manager');
  expect(r1.canOwn).toBe(false);
  const snapAfterM1 = await W.snapshotServer(m1.actor.page);
  await m1.actor.context.close();

  // מנהלת שנייה במכשיר חדש: מחזירה תמונה להקרנה ומשהה.
  // מצב ההקרנה משוחזר מהשרת, ולכן הלחיצה הראשונה משהה לשומר מסך.
  const m2 = await enterClaimedManager(browser, snapAfterM1, mgr2, active);
  const r2 = await m2.actor.page.evaluate(async () => {
    window.eventPhotos = window.eventPhotos || {};
    window.eventPhotos[S.ev.code] = (window.__photosDocs || []).map(p => ({ ...p }));
    const unhiddenOk = await hideFromProjection('mgr-hide', '', false);
    const keptAfterUnhide = filterProjPhotos(window.__photosDocs || []).map(p => p.id).sort();
    nav('live');
    await new Promise(res => setTimeout(res, 300));
    const seenOnOpen = { projectionActive: S.ev.projectionActive, liveActive: S.liveActive,
      btn: document.getElementById('live-btn').textContent,
      statusVisible: document.getElementById('live-status-note').style.display };
    await toggleLive();
    const afterFirstPress = { active: S.ev.projectionActive, live: S.liveActive,
      stored: window.__store['events/' + S.ev.code].projectionActive,
      btn: document.getElementById('live-btn').textContent };
    await toggleLive();
    const afterSecondPress = { active: S.ev.projectionActive,
      stored: window.__store['events/' + S.ev.code].projectionActive };
    return { unhiddenOk, keptAfterUnhide, seenOnOpen, afterFirstPress, afterSecondPress };
  });
  expect(r2.unhiddenOk).toBe(true);
  expect(r2.keptAfterUnhide).toEqual(['mgr-hide', 'mgr-sharp']);
  expect(r2.seenOnOpen.projectionActive).toBe(true);
  expect(r2.seenOnOpen.liveActive).toBe(true);
  expect(r2.seenOnOpen.btn).toContain('עצור הקרנה');
  expect(r2.seenOnOpen.statusVisible).toBe('flex');
  expect(r2.afterFirstPress.active).toBe(false);
  expect(r2.afterFirstPress.live).toBe(false);
  expect(r2.afterFirstPress.stored).toBe(false);
  expect(r2.afterFirstPress.btn).toContain('הפעל הקרנה');
  expect(r2.afterSecondPress).toEqual({ active: true, stored: true });
  await m2.actor.context.close();
});

test('WORLD-34: בעלים מבטל מנהל אחד, השני ממשיך, המבוטל נחסם', async ({ browser }) => {
  test.setTimeout(120000);
  const { active, mgr1, mgr2, snap } = await setupTwoManagers(browser);

  const owner = await W.openActor(browser);
  await W.restoreServer(owner.page, snap);
  await W.enterAs(owner.page, 'owner', active);
  await owner.page.evaluate(() => { nav('share'); showManagerInviteUI(); });
  await owner.page.waitForFunction(() =>
    document.getElementById('mgr-list').textContent.includes('מנהל ראשון') &&
    document.getElementById('mgr-list').textContent.includes('מנהלת שנייה'));
  const revoked = await owner.page.evaluate(async ({ code, uid1, uid2 }) => {
    await revokeEventManager(uid1);
    return {
      mgr1: window.__store['events/' + code + '/managers/' + uid1],
      mgr2: window.__store['events/' + code + '/managers/' + uid2],
    };
  }, { code: active.code, uid1: mgr1.uid, uid2: mgr2.uid });
  expect(revoked.mgr1.active).toBe(false);
  expect(revoked.mgr1.revokedAt).toBeTruthy();
  expect(revoked.mgr2.active).toBe(true);
  const snapRevoked = await W.snapshotServer(owner.page);
  await owner.context.close();

  const blocked = await enterClaimedManager(browser, snapRevoked, mgr1, active);
  expect(blocked.info.isManager).toBe(false);
  expect(blocked.info.role).not.toBe('manager');
  expect(blocked.info.canOperate).toBe(false);
  const blockedOps = await blocked.actor.page.evaluate(async () => {
    window.__photosDocs = [{ id: 'revoked-photo', url: 'data:image/png;base64,x', uploaderName: 'אורח' }];
    const screens = {};
    nav('manager_entry');
    for (const s of ['manager_dashboard', 'guests', 'live']) { nav(s); screens[s] = S.cur; }
    const added = await addApprovedGuest('050-6666666', 'לא אמור להתווסף');
    const removed = await removeApprovedGuest('050-1111111');
    const hidden = await hideFromProjection('revoked-photo', '', true);
    const before = S.ev.projectionActive;
    await toggleLive();
    return { screens, added, removed, hidden,
      projectionBefore: before, projectionAfter: S.ev.projectionActive };
  });
  for (const [screen, reached] of Object.entries(blockedOps.screens)) {
    expect(reached, 'revoked manager must not reach ' + screen).not.toBe(screen);
  }
  expect(blockedOps.added).toBe(false);
  expect(blockedOps.removed).toBe(false);
  expect(blockedOps.hidden).toBe(false);
  expect(blockedOps.projectionAfter).toBe(blockedOps.projectionBefore);
  const snapBlocked = await W.snapshotServer(blocked.actor.page);
  await blocked.actor.context.close();

  const m2 = await enterClaimedManager(browser, snapBlocked, mgr2, active);
  expect(m2.info).toMatchObject({ role: 'manager', isManager: true, canOperate: true, canOwn: false });
  const continued = await m2.actor.page.evaluate(async () => {
    nav('guests');
    const added = await addApprovedGuest('050-6666666', 'נוסף אחרי הביטול');
    nav('live');
    await toggleLive();
    return { added, projectionActive: S.ev.projectionActive,
      stored: window.__store['events/' + S.ev.code].projectionActive };
  });
  expect(continued).toEqual({ added: true, projectionActive: true, stored: true });
  await m2.actor.context.close();
});

test('WORLD-35: מנהל יוצא וחוזר, מזוהה בלי לתבוע שוב את ההזמנה', async ({ browser }) => {
  const invite = await ownerCreatesInvite(browser, null, null);
  const claimed = await managerOpensInvite(browser, invite.snap, {
    name: 'מנהל חוזר', email: 'mgr-return@sim.test',
    inviteCode: invite.inviteCode, eventCode: invite.active.code,
  });
  const before = await claimed.actor.page.evaluate((code) => ({
    uid: mpCurrentUser.uid, screen: S.cur, role: currentEventRole(),
    invite: window.__store['events/' + code + '/invites/' + Object.keys(window.__store)
      .find(k => k.startsWith('events/' + code + '/invites/')).split('/').pop()],
    managers: Object.keys(window.__store).filter(k => k.startsWith('events/' + code + '/managers/')).length,
  }), invite.active.code);
  expect(before.screen).toBe('manager_dashboard');
  expect(before.role).toBe('manager');

  await claimed.actor.page.evaluate(async () => { await mpSignOut(); });
  const signedOut = await claimed.actor.page.evaluate(() => ({
    user: mpCurrentUser, managerActive: S._managerActive, evCode: S.ev && S.ev.code,
  }));
  expect(signedOut.user).toBeNull();
  expect(signedOut.managerActive).toBe(false);

  // כפתור האישור חוזר להיות לחיץ אחרי התביעה, בלי טעינת דף מחדש.
  const confirmDisabledSamePage = await claimed.actor.page.evaluate(() =>
    document.querySelector('#mgr-confirm-card button').disabled);
  expect(confirmDisabledSamePage).toBe(false);

  // חזרה עם אותו חשבון ואותו קישור ישן: זיהוי לפי רשומת המנהל, בלי תביעה חדשה
  await claimed.actor.page.evaluate(({ inviteCode, code }) => {
    sessionStorage.setItem('pending_mgr_invite', inviteCode);
    sessionStorage.setItem('pending_mgr_ev', code);
    nav('manager_entry');
  }, { inviteCode: invite.inviteCode, code: invite.active.code });
  await claimed.actor.page.fill('#mgr-email', 'mgr-return@sim.test');
  await claimed.actor.page.fill('#mgr-pass', 'secret1');
  await claimed.actor.page.evaluate(() => doManagerLogin());
  await expect(claimed.actor.page.locator('#mgr-confirm-card')).toBeVisible();
  await claimed.actor.page.getByTestId('btn-confirm-manager').click();
  await claimed.actor.page.waitForFunction(() => S.cur === 'manager_dashboard', null, { timeout: 10000 });
  const after = await claimed.actor.page.evaluate((code) => ({
    uid: mpCurrentUser.uid, screen: S.cur, role: currentEventRole(),
    isManager: isManagerSession(), canOperate: canOperateEvent(), canOwn: canOwnEvent(),
    invite: window.__store['events/' + code + '/invites/' + Object.keys(window.__store)
      .find(k => k.startsWith('events/' + code + '/invites/')).split('/').pop()],
    managers: Object.keys(window.__store).filter(k => k.startsWith('events/' + code + '/managers/')).length,
  }), invite.active.code);
  expect(after.uid).toBe(before.uid);
  expect(after.screen).toBe('manager_dashboard');
  expect(after.role).toBe('manager');
  expect(after.isManager).toBe(true);
  expect(after.canOperate).toBe(true);
  expect(after.canOwn).toBe(false);
  expect(after.managers).toBe(before.managers);
  expect(after.invite.claimedBy).toBe(before.invite.claimedBy);
  expect(after.invite.claimedAt).toBe(before.invite.claimedAt);
  expect(claimed.actor.errors).toEqual([]);
  await claimed.actor.context.close();
});
