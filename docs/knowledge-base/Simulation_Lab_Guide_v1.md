# MomenPix — Simulation Lab Guide

עודכן: 23 בדצמבר 2026

Simulation Lab בודק את הקוד המקומי החדש, לא את האתר הפרוס הישן. Firebase, Cloudinary, מצלמה וטביעת אצבע מוחלפים בסטאבים; שום שירות אמיתי לא נגע בבדיקות האלה.

## מה נבדק

- מלאי כפתורים/שדות/קישורים ומטפלים חסרים.
- כניסה, הרשמה, איפוס סיסמה, בית עם אירועים שפתחתי בנפרד מאירועים שאני מנהל בהם.
- תפקידים: בעל אירוע, מנהל אירוע שאינו בעלים, אורח, מנהל מערכת.
- טביעת אצבע כמנעול מכשיר מעל חיבור קיים, עם WebAuthn מדומה.
- ענן בעל אירוע בפיילוט, בלי מגבלת תמונות.
- מצלמה, ImageCapture, burst, וידאו, תור העלאה, כשל ענן, רישום חוזר בלי כפילות.
- גלריה, סינון לפי שעה/מצלם, הסתרה מהקרנה, מחיקה, pagination.
- הקרנה סלקטיבית: מטושטשות/חשוכות לא עולות למסך, טובות קודם, גלריה מלאה.
- דשבורד מנהל מערכת: נתוני שרת, חיפוש, פירוט, סיסמה, ייצוא CSV בטוח, הכנסה/אחסון בלי מספרים מומצאים.
- תהליכים בהמתנה מסומנים בכנות: אלבום, קליפ, עננים אחרים, פנורמה, Analytics.
- צ׳אט אירוע אמיתי מול סטאב Firestore, סינון, ZIP לבעלים בלבד.

## איך מריצים

```bash
node tests/syntax-check.js
node tests/check-index.js
npx playwright test tests/simulation/core/ -c playwright.simulation.config.js --retries=0
npx playwright test tests/ui.spec.js --config=playwright.config.js --retries=0
npx playwright test tests/simulation/experimental/ -c playwright.simulation.config.js --retries=0
```

חוקי Firestore דורשים אמולטור עם Java ו־Firebase CLI:

```bash
firebase emulators:start --only firestore --project momenpix-rules-test --config firebase.json
npx jest tests/firestore-rules.test.js --testTimeout=30000 --forceExit
```

ב־CI האמולטור מותקן ורץ לפני בדיקות החוקים. אסור לפרסם חוקים לפני שהן ירוקות ב־CI.

## תוצאות מקומיות אחרונות — 23 בדצמבר 2026

| בדיקה | תוצאה |
|---|---:|
| תחביר JS | עבר, 3 בלוקי סקריפט |
| סטטי | 276/276 |
| סימולציה core | 48/48 |
| UI | 60/60 |
| סימולציה experimental | 15/15 |
| חוקי Firestore | 97 בדיקות כתובות; לא רצו מקומית כי אין Java/Firebase CLI במכונה הזו; חובה ירוק ב־CI לפני פרסום חוקים |

## מה סימולציה לא מוכיחה

- טביעת אצבע/פנים בטלפון האמיתי של עוזי.
- מייל איפוס סיסמה שמגיע לתיבה אמיתית.
- יצירת אירוע והעלאה/הורדה מול Cloudinary אמיתי של בעל אירוע.
- מצלמת אייפון אמיתית, איכות תמונה, פלאש, פוקוס.
- הזמנת מנהל בחשבון/מכשיר שני וחזרה למחרת.
- מסך הקרנה באולם.
- כוונון סף איכות על תמונות אירוע אמיתיות.
- עומס אירוע גדול: תור, גלריה ו־ZIP.

## קבצים

```text
tests/check-index.js
tests/syntax-check.js
tests/firestore-rules.test.js
tests/ui.spec.js
tests/mocks/app-stubs.js
tests/simulation/core/
  camera.core.spec.js
  comprehensive-fix.core.spec.js
  download.core.spec.js
  full-coverage.core.spec.js
  owner-cloud.core.spec.js
  projection-quality.core.spec.js
  reliability.core.spec.js
  security.core.spec.js
tests/simulation/experimental/
  camera.experimental.spec.js
  upload.experimental.spec.js
  ux001.experimental.spec.js
```
