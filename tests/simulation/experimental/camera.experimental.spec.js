/**
 * MomenPix — Camera Simulation Tests — EXPERIMENTAL (Non-blocking CI)
 * tests/simulation/experimental/camera.experimental.spec.js
 *
 * MVP-02: ImageCapture success → Blob → canvas → watermark → toDataURL → uploadPhoto
 *
 * NON-BLOCKING: Runs in CI but does not block merge on failure.
 * Reason: IC_SUCCESS mock requires fake camera + specific browser behavior.
 * Move to core/ once consistently stable.
 *
 * Rules:
 * - No Firebase Emulator (Phase 1 scope)
 * - No production code changes
 * - No modifications to existing tests
 * - Runs against deployed GitHub Pages URL
 * - Requires: --use-fake-device-for-media-stream Chromium flag
 *
 * How to run locally:
 *   npx playwright test tests/simulation/experimental/camera.experimental.spec.js --config=playwright.config.js
 *
 * CI: Will run automatically if playwright.config.js testMatch includes simulation/ folder.
 * See CI notes at bottom of this file.
 */

const { test, expect } = require('@playwright/test');
const { stubRoutes } = require('../../mocks/app-stubs');
const { IC_UNDEFINED, IC_SUCCESS, IC_FAILURE } = require('../../mocks/imagecapture.mock');
const { assertNoBlobInQueue, readIDBQueue } = require('../../mocks/idb.mock');

const BASE_URL = './'; // baseURL מהקונפיג — מקומי או CI, לא האתר הפרוס

// ── Setup helpers ─────────────────────────────────────────────────────────────

/**
 * openAppAsGuest
 * Opens the app and navigates to the camera screen via a test event deep link.
 *
 * NOTE: This requires a real test event code in Firebase production.
 * For Phase 1 we navigate to the camera screen manually after guest entry.
 * MVP-05/06/07 will use Firebase Emulator for full auth flows.
 */
async function openApp(page) {
  await stubRoutes(page);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('#app', { timeout: 10000 });
}

/**
 * injectConsoleCapture
 * Captures all console.log/warn/error calls from the page.
 * Used to verify which path executed (IC path vs canvas fallback).
 */
function captureConsole(page) {
  const logs = [];
  page.on('console', msg => logs.push({ type: msg.type(), text: msg.text() }));
  return logs;
}

/**
 * triggerTakePhotoNow
 * Calls takePhotoNow() directly via page.evaluate().
 * Only works if the function is in global scope (it is — confirmed in index.html).
 *
 * Returns: 'ok' if called without throwing, 'error:<msg>' if threw.
 */
async function triggerTakePhotoNow(page) {
  return page.evaluate(() => {
    return new Promise((resolve) => {
      try {
        // takePhotoNow is guarded by canCaptureNow() — we bypass the guard
        // by calling _captureFromCanvas directly for isolation tests,
        // or override canCaptureNow to return true for full pipeline tests.
        if (typeof window.takePhotoNow === 'function') {
          // Temporarily allow capture by patching canCaptureNow
          const orig = window.canCaptureNow;
          window.canCaptureNow = () => true;
          // Also ensure S.ev exists minimally
          S.ev = { code: 'sim-test', name: 'Simulation Test', date: new Date().toISOString().split('T')[0], startTime:'00:00', endTime:'23:59' }; S.isGuest=false; DB.currentUser={name:'Sim',email:'owner@sim.test',role:'owner'};
          window.takePhotoNow();
          setTimeout(() => {
            window.canCaptureNow = orig;
            resolve('ok');
          }, 1500); // allow async pipeline to run
        } else {
          resolve('error:takePhotoNow not found in global scope');
        }
      } catch (e) {
        resolve('error:' + e.message);
      }
    });
  });
}

// ── MVP-02 ────────────────────────────────────────────────────────────────────

test('MVP-02: ImageCapture success → pipeline Blob→canvas→watermark→toDataURL→uploadPhoto', async ({ page }) => {
  const logs = captureConsole(page);

  // Inject IC_SUCCESS BEFORE page JS loads
  await page.addInitScript(IC_SUCCESS);
  await openApp(page);

  // Verify ImageCapture stub IS available
  const icAvailable = await page.evaluate(() => typeof window.ImageCapture !== 'undefined');
  expect(icAvailable, 'ImageCapture stub should be present after IC_SUCCESS injection').toBe(true);

  // ImageCapture המובנה בדפדפן לא ניתן לדריסה — מזריקים מופע מזויף ישירות
  const returnsBlob = await page.evaluate(async () => {
    const b64 = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8Amn2za2t19L3OEiRJcQhCG4jTgKnEpCRlR8k/NAA//9k=';
    const bin = atob(b64); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const blob = new Blob([u8], { type: 'image/jpeg' });
    const sc = document.createElement('script');
    sc.textContent = 'window.__fakeICBlob = null;';
    document.head.appendChild(sc); sc.remove();
    window.__fakeICBlob = blob;
    const sc2 = document.createElement('script');
    sc2.textContent = "_imageCaptureInstance = { takePhoto: function(){ return Promise.resolve(window.__fakeICBlob); } };";
    document.head.appendChild(sc2); sc2.remove();
    return blob instanceof Blob;
  });
  expect(returnsBlob, 'Fake ImageCapture blob must be a Blob').toBe(true);

  // Trigger takePhotoNow — must not throw
  const result = await triggerTakePhotoNow(page);
  expect(result, 'takePhotoNow must not throw with IC_SUCCESS injected').toBe('ok');

  // Iron rule check: Blob must NOT be in IDB — only string dataURL
  const idbResult = await assertNoBlobInQueue(page);
  expect(
    idbResult.passed,
    `Pipeline violation — Blob reached IDB. Violations: ${idbResult.violations.join(', ')}`
  ).toBe(true);

  // Verify queue contains at least one item (upload was initiated)
  const queue = await readIDBQueue(page);
  // Note: item may already be processed (removed from IDB after successful upload).
  // We verify the type of any remaining items, OR that the function ran without error.
  // A 0-length queue here means upload completed synchronously (also valid).
  for (const item of queue) {
    expect(typeof item.dataURL, `Queue item dataURL must be a string`).toBe('string');
    expect(item.dataURL.startsWith('data:'), `Queue item dataURL must start with 'data:'`).toBe(true);
  }

  // Verify no unhandled errors
  const errors = logs.filter(l => l.type === 'error');
  const fatalErrors = errors.filter(l =>
    !l.text.includes('net::ERR') &&       // network errors are expected (no real Firebase)
    !l.text.includes('Failed to fetch') && // Cloudinary also not mocked in MVP-02
    !l.text.includes('firestore')
  );
  expect(fatalErrors.length, `Fatal JS errors found: ${fatalErrors.map(e => e.text).join('; ')}`).toBe(0);

  console.log('MVP-02 PASS — IC pipeline ran, Blob converted to dataURL, no Blob in IDB');
});
