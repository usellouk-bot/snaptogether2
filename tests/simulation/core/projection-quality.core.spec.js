/**
 * MomenPix — סינון איכות להקרנה (CORE), החלטת עוזי 2026-12-23
 * QUAL-01 מטושטשת/חשוכה לא עולות להקרנה, חדה ובלי-ציון עולות
 * QUAL-02 הסתרה ידנית גוברת גם על תמונה חדה
 * QUAL-03 סבב: הטובות קודם ולעתים קרובות יותר, בלי להרעיב
 * QUAL-04 גלריה עדיין מציגה הכול (סינון להקרנה בלבד)
 * Firebase מוחלף בסטאב משותף; שום שירות אמיתי לא נגע.
 */
const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');

async function openApp(page) {
  await stubRoutes(page);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.filterProjPhotos === 'function'
    && typeof window.buildProjRotation === 'function');
  await page.waitForTimeout(600);
}

const PHOTOS = [
  {id:'sharp', url:'https://sim.test/sharp.jpg', type:'image', uploadedAt:6000,
   curator_p0:{technical:88, sharpness:92, exposure:82, failed:false}},
  {id:'blurry', url:'https://sim.test/blurry.jpg', type:'image', uploadedAt:5000,
   curator_p0:{technical:34, sharpness:0, exposure:85, failed:false}},
  {id:'dark', url:'https://sim.test/dark.jpg', type:'image', uploadedAt:4000,
   curator_p0:{technical:36, sharpness:60, exposure:0, failed:false}},
  {id:'ok', url:'https://sim.test/ok.jpg', type:'image', uploadedAt:3000,
   curator_p0:{technical:55, sharpness:45, exposure:70, failed:false}},
  {id:'unscored', url:'https://sim.test/unscored.jpg', type:'image', uploadedAt:2000},
  {id:'failed', url:'https://sim.test/failed.jpg', type:'image', uploadedAt:1500,
   curator_p0:{technical:null, failed:true}},
  {id:'hidden-sharp', url:'https://sim.test/hidden.jpg', type:'image', uploadedAt:7000,
   hiddenFromProjection:true,
   curator_p0:{technical:95, sharpness:97, exposure:90, failed:false}},
  {id:'clip', url:'https://sim.test/clip.mp4', type:'video', uploadedAt:8000,
   curator_p0:{technical:90, sharpness:90, exposure:90, failed:false}}
 ];

test('QUAL-01: מטושטשת וחשוכה לא עולות, חדה ובלי-ציון עולות', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate((photos) => {
    const ids = filterProjPhotos(photos).map(p => p.id);
    return { ids,
      blurryPass: projQualityPasses(photos[1]),
      darkPass: projQualityPasses(photos[2]),
      sharpPass: projQualityPasses(photos[0]),
      unscoredPass: projQualityPasses(photos[4]),
      failedPass: projQualityPasses(photos[5]) };
  }, PHOTOS);
  expect(r.blurryPass).toBe(false);
  expect(r.darkPass).toBe(false);
  expect(r.sharpPass).toBe(true);
  expect(r.unscoredPass).toBe(true);
  expect(r.failedPass).toBe(true);
  expect(r.ids).toContain('sharp');
  expect(r.ids).toContain('ok');
  expect(r.ids).toContain('unscored');
  expect(r.ids).not.toContain('blurry');
  expect(r.ids).not.toContain('dark');
  expect(r.ids).not.toContain('clip');
});

test('QUAL-02: הסתרה ידנית גוברת גם על תמונה חדה', async ({ page }) => {
  await openApp(page);
  const ids = await page.evaluate((photos) =>
    filterProjPhotos(photos).map(p => p.id),
    PHOTOS);
  expect(ids).not.toContain('hidden-sharp');
});

test('QUAL-03: סבב מעדיף איכות, כולן מופיעות, הטובות כפול', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate((photos) => {
    const passed = filterProjPhotos(photos);
    const rotation = buildProjRotation(passed).map(p => p.id);
    const counts = {};
    rotation.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
    return { rotation, counts, passedIds: passed.map(p => p.id) };
  }, PHOTOS);
  // הטובה ביותר ראשונה
  expect(r.rotation[0]).toBe('sharp');
  // אף תמונה שעברה לא מורעבת
  r.passedIds.forEach(id => expect(r.counts[id]).toBeGreaterThanOrEqual(1));
  // החצי האיכותי מופיע כפול מהחלשות שעברו
  expect(r.counts['sharp']).toBe(2);
  expect(r.counts['failed']).toBe(1);
});

test('QUAL-04: גלריה מציגה הכול, גם מטושטשת וחשוכה', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(async (photos) => {
    S.isGuest = false;
    S.ev = { code: 'STQUAL', name: 'אירוע', ownerId: 'sim-owner', guests: [] };
    mpCurrentUser = { uid: 'sim-owner', isAnonymous: false, email: 'o@sim.test' };
    window.eventPhotos = window.eventPhotos || {};
    window.eventPhotos['STQUAL'] = photos.map(p => Object.assign(
      { ts: new Date(p.uploadedAt).toISOString(), uploaderName: 'אורח' }, p));
    _renderGalleryPhotos(window.eventPhotos['STQUAL']);
    const cells = document.querySelectorAll('#gal-grid .g-cell').length;
    const count = document.getElementById('gal-cnt-photos').textContent;
    return { cells, count };
  }, PHOTOS);
  // 7 תמונות + וידאו אחד בגלריה — שום סינון איכות
  expect(r.cells).toBe(8);
  expect(r.count).toBe('7');
});
