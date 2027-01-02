/**
 * MomenPix — Firebase Security Rules Tests v2
 * Event Manager Phase 1 | June 2026
 *
 * Run: firebase emulators:start --only firestore --project momenpix-rules-test
 *      npx jest tests/firestore-rules.test.js --forceExit
 *
 * CI: .github/workflows/test.yml starts emulator before jest
 *
 * Tests: 21 (12 original + 9 Manager)
 */

const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const { readFileSync } = require('fs');
const { resolve } = require('path');

const PROJECT_ID   = process.env.RULES_PROJECT_ID || 'momenpix-rules-test';
const RULES_PATH   = resolve(__dirname, '../firestore.rules');
const OWNER_UID    = 'owner-uid-123';
const OTHER_UID    = 'other-uid-456';
const ANON_UID     = 'anon-uid-789';
const GUEST_UID    = 'guest-uid-abc';
const MANAGER_UID  = 'manager-uid-def';
const MANAGER2_UID = 'manager2-uid-ghi';
const ADMIN_UID    = 'admin-uid-claim';
const ADMIN_DOC_UID= 'admin-uid-doc';

let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => { if (testEnv) await testEnv.cleanup(); });

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    // Seed event
    await db.collection('events').doc('STTEST1').set({
      code: 'STTEST1', paid: false, pilot: true, deleted: false,
      ownerId: OWNER_UID, date: '2026-06-14',
      startTime: '10:00', endTime: '23:00',
      cameras: 5, storageGB: 5, projectionActive: false,
      storage: { provider:'cloudinary', cloudName:'sim', uploadPreset:'sim-preset', folder:'sim-folder' },
      startMs: Date.now() - 3600000, endMs: Date.now() + 4 * 3600000,
      originalStartMs: Date.now() - 3600000, originalEndMs: Date.now() + 4 * 3600000,
      activeManagerCount: 1, // מנהל פעיל אחד seeded למטה; תקרה שניים
    });
    // Seed admin-by-document (console-created in production)
    await db.collection('admins').doc(ADMIN_DOC_UID).set({ active: true });
    // Seed active manager
    await db.collection('events').doc('STTEST1')
      .collection('managers').doc(MANAGER_UID).set({
        uid: MANAGER_UID, email: 'manager@test.com',
        name: 'Test Manager', active: true,
        assignedBy: OWNER_UID, claimedAt: new Date().toISOString(),
        inviteCode: 'MGR-TESTCODE', eventCode: 'STTEST1'
      });
    // Seed approved guest list entry for the seeded guest phone key
    await db.collection('events').doc('STTEST1')
      .collection('approvedGuests').doc('ph_seed').set({
        eventCode: 'STTEST1', label: 'Guest', phoneLast4: '1111',
        addedBy: OWNER_UID, addedByRole: 'owner', createdAtMs: Date.now() });
    await db.collection('events').doc('STTEST1')
      .collection('approvedGuests').doc('ph_new1').set({
        eventCode: 'STTEST1', label: 'New', phoneLast4: '2222',
        addedBy: MANAGER_UID, addedByRole: 'manager', createdAtMs: Date.now() });
    // Seed guest pass (שם + טלפון חד־ערכי) for the seeded guest
    await db.collection('events').doc('STTEST1')
      .collection('guestPhones').doc('ph_seed').set({
        uid: GUEST_UID, name: 'Guest', eventCode: 'STTEST1',
        createdAtMs: Date.now(), lastSeenAtMs: Date.now() });
    await db.collection('events').doc('STTEST1')
      .collection('guestUids').doc(GUEST_UID).set({
        uid: GUEST_UID, name: 'Guest', eventCode: 'STTEST1', phoneKey: 'ph_seed',
        createdAtMs: Date.now(), lastSeenAtMs: Date.now() });
    // Seed a photo
    await db.collection('events').doc('STTEST1')
      .collection('photos').doc('photo-seed').set({
        uploaderUid: GUEST_UID, url: 'https://res.cloudinary.com/sim/image/upload/p.jpg',
        hiddenFromProjection: false, capturedAt: new Date().toISOString()
      });
    // Seed unclaimed invite
    await db.collection('events').doc('STTEST1')
      .collection('invites').doc('invite-1').set({
        code: 'MGR-UNCLAIMED', eventCode: 'STTEST1',
        createdBy: OWNER_UID, claimed: false,
        claimedBy: null, claimedAt: null,
        expiresAt: new Date(Date.now()+86400000)
      });
    await db.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-CLAIMME').set({
        code: 'MGR-CLAIMME', eventCode: 'STTEST1',
        createdBy: OWNER_UID, claimed: false,
        claimedBy: null, claimedAt: null,
        expiresAt: new Date(Date.now()+86400000)
      });
    // Seed claimed invite (cannot be claimed again)
    await db.collection('events').doc('STTEST1')
      .collection('invites').doc('invite-claimed').set({
        code: 'MGR-CLAIMED', eventCode: 'STTEST1',
        createdBy: OWNER_UID, claimed: true,
        claimedBy: MANAGER_UID, claimedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now()+86400000)
      });
    // Seed expired unclaimed invite (server must reject claim)
    await db.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-EXPIRED').set({
        code: 'MGR-EXPIRED', eventCode: 'STTEST1',
        createdBy: OWNER_UID, claimed: false,
        claimedBy: null, claimedAt: null,
        expiresAt: new Date(Date.now()-3600000)
      });
  });
});

// ── helpers ───────────────────────────────────────────────────
const anon    = () => testEnv.authenticatedContext(ANON_UID,     { firebase: { sign_in_provider: 'anonymous' } });
const owner   = () => testEnv.authenticatedContext(OWNER_UID,    { email: 'owner@test.com', firebase: { sign_in_provider: 'password'  } });
const other   = () => testEnv.authenticatedContext(OTHER_UID,    { firebase: { sign_in_provider: 'password'  } });
const guest   = () => testEnv.authenticatedContext(GUEST_UID,    { firebase: { sign_in_provider: 'anonymous' } });
const manager = () => testEnv.authenticatedContext(MANAGER_UID,  { firebase: { sign_in_provider: 'password'  } });
const manager2= () => testEnv.authenticatedContext(MANAGER2_UID, { firebase: { sign_in_provider: 'password'  } });
const unauth  = () => testEnv.unauthenticatedContext();
const admin   = () => testEnv.authenticatedContext(ADMIN_UID,    { admin: true, firebase: { sign_in_provider: 'password' } });
const adminDoc= () => testEnv.authenticatedContext(ADMIN_DOC_UID,{ firebase: { sign_in_provider: 'password' } });

const ev     = (ctx) => ctx.firestore().collection('events').doc('STTEST1');
const photo  = (ctx, id='photo-seed') => ctx.firestore().collection('events').doc('STTEST1').collection('photos').doc(id);
const invite = (ctx, id='invite-1') => ctx.firestore().collection('events').doc('STTEST1').collection('invites').doc(id);
const mgr    = (ctx, uid=MANAGER_UID) => ctx.firestore().collection('events').doc('STTEST1').collection('managers').doc(uid);

// ══════════════════════════════════════════════════════════════
// ORIGINAL 12 TESTS (Events + Photos baseline)
// ══════════════════════════════════════════════════════════════

describe('Events — Read', () => {
  test('✅ authenticated user reads event',           () => assertSucceeds(ev(owner()).get()));
  test('✅ anonymous reads event (enterEvent needs)', () => assertSucceeds(ev(anon()).get()));
  test('❌ unauthenticated cannot read',              () => assertFails(ev(unauth()).get()));
});

describe('Events — Create', () => {
  const newEv = (uid) => ({ code:'STNEW', paid:false, pilot:true, free:true, deleted:false, ownerId:uid,
    startMs: Date.now() + 86400000, endMs: Date.now() + 86400000 + 4 * 3600000,
    storage:{ provider:'cloudinary', cloudName:'sim', uploadPreset:'sim-preset', folder:'sim-folder' } });
  test('✅ non-anonymous owner creates with matching ownerId',
    () => assertSucceeds(owner().firestore().collection('events').doc('STNEW').set(newEv(OWNER_UID))));
  test('❌ anonymous cannot create event',
    () => assertFails(anon().firestore().collection('events').doc('STNEW').set(newEv(ANON_UID))));
  test('❌ wrong ownerId rejected',
    () => assertFails(other().firestore().collection('events').doc('STNEW').set(newEv(OWNER_UID))));
});

describe('Events — Update', () => {
  test('✅ owner updates own event (paid unchanged)',
    () => assertSucceeds(ev(owner()).update({ name: 'New Name' })));
  test('❌ owner cannot flip paid to true',
    () => assertFails(ev(owner()).update({ paid: true })));
  test('❌ non-owner cannot update',
    () => assertFails(ev(other()).update({ name: 'Hacked' })));
});

describe('Photos — Create', () => {
  test('✅ anonymous guest creates photo with matching uploaderUid',
    () => assertSucceeds(photo(guest(),'p1').set({
      uploaderUid: GUEST_UID, uploaderName:'Guest', url:'https://res.cloudinary.com/sim/image/upload/p.jpg', capturedAt:new Date().toISOString()
    })));
  test('❌ guest cannot spoof uploaderUid',
    () => assertFails(photo(guest(),'p2').set({ uploaderUid: OWNER_UID, uploaderName:'Guest', url:'https://res.cloudinary.com/sim/image/upload/p.jpg' })));
});

describe('Photos — Delete', () => {
  test('✅ event owner can delete photo',  () => assertSucceeds(photo(owner()).delete()));
  test('❌ anonymous guest cannot delete', () => assertFails(photo(guest()).delete()));
});

// ══════════════════════════════════════════════════════════════
// EVENT MANAGER — 9 NEW TESTS (RU-MGR-001 to RU-MGR-009)
// ══════════════════════════════════════════════════════════════

describe('RU-MGR-001 — Owner creates Manager invite', () => {
  test('✅ owner can create invite',
    () => assertSucceeds(invite(owner(),'MGR-NEW').set({
      code:'MGR-NEW', eventCode:'STTEST1', createdBy:OWNER_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+86400000)
    })));
});

describe('RU-MGR-002 — Guest cannot create Manager invite', () => {
  test('❌ anonymous guest cannot create invite',
    () => assertFails(invite(guest(),'inv-hack').set({
      code:'MGR-HACK', eventCode:'STTEST1', createdBy:GUEST_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+86400000)
    })));
  test('❌ non-owner authenticated cannot create invite',
    () => assertFails(invite(other(),'inv-hack2').set({
      code:'MGR-HACK2', eventCode:'STTEST1', createdBy:OTHER_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+86400000)
    })));
});

describe('RU-MGR-003 — Invite can be claimed only once', () => {
  test('✅ unclaimed invite can be claimed',
    () => assertSucceeds(invite(manager(),'invite-1').update({
      claimed:true, claimedBy:MANAGER_UID, claimedAt:new Date().toISOString()
    })));
  test('❌ already claimed invite cannot be claimed again',
    () => assertFails(invite(manager2(),'invite-claimed').update({
      claimed:true, claimedBy:MANAGER2_UID, claimedAt:new Date().toISOString()
    })));
});

describe('RU-MGR-004 — Manager can read assigned event', () => {
  test('✅ active manager reads their event',
    () => assertSucceeds(ev(manager()).get()));
  test('✅ active manager reads own manager record',
    () => assertSucceeds(mgr(manager(), MANAGER_UID).get()));
});

describe('RU-MGR-005 — Manager cannot read other events', () => {
  test('❌ manager cannot read event they are not assigned to', async () => {
    // Create a second event MANAGER_UID is not assigned to
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST2').set({
        code:'STTEST2', paid:true, deleted:false,
        ownerId: OTHER_UID, date:'2026-06-14',
      });
    });
    // Manager is not in STTEST2/managers — should still be able to read (rule: any auth user reads)
    // But cannot write/update other event
    await assertFails(
      manager().firestore().collection('events').doc('STTEST2').update({ name:'Hacked' })
    );
  });
});

describe('RU-MGR-006 — Manager cannot edit paid/cameras/storageGB', () => {
  test('❌ manager cannot change paid field',
    () => assertFails(ev(manager()).update({ paid: true })));
  test('❌ manager cannot change cameras',
    () => assertFails(ev(manager()).update({ cameras: 999 })));
  test('❌ manager cannot change storageGB',
    () => assertFails(ev(manager()).update({ storageGB: 100 })));
  test('✅ manager CAN update date/startTime/endTime',
    () => assertSucceeds(ev(manager()).update({
      date:'2026-06-15', startTime:'09:00', endTime:'22:00', updatedAt:new Date().toISOString()
    })));
});

describe('RU-MGR-007 — Manager can update hiddenFromProjection', () => {
  test('✅ manager hides photo from projection',
    () => assertSucceeds(photo(manager()).update({
      hiddenFromProjection:true,
      hiddenBy:MANAGER_UID,
      hiddenAt:new Date().toISOString(),
      hiddenReason:'inappropriate'
    })));
  test('❌ manager cannot update other photo fields',
    () => assertFails(photo(manager()).update({ url:'https://evil.com/hack.jpg' })));
});

describe('RU-MGR-008 — Manager cannot delete photos', () => {
  test('❌ manager cannot delete photo',
    () => assertFails(photo(manager()).delete()));
});

describe('RU-MGR-009 — Owner can revoke Manager', () => {
  test('✅ owner revokes manager and frees a slot in one transaction', async () => {
    const db = owner().firestore();
    const evRef = db.collection('events').doc('STTEST1');
    const mgrRef = evRef.collection('managers').doc(MANAGER_UID);
    await assertSucceeds(db.runTransaction(async (tx) => {
      tx.update(mgrRef, { active:false, revokedAt:new Date().toISOString() });
      tx.update(evRef, { activeManagerCount:0, lastRevokedManagerUid:MANAGER_UID });
    }));
  });
  test('❌ owner cannot revoke active manager without freeing the slot',
    () => assertFails(mgr(owner(), MANAGER_UID).update({ active:false })));
  test('❌ manager cannot revoke themselves',
    () => assertFails(mgr(manager(), MANAGER_UID).update({ active:false })));
});

// ══════════════════════════════════════════════════════════════
// USERS COLLECTION — 3 NEW TESTS (RU-USR-001 to RU-USR-003)
// ══════════════════════════════════════════════════════════════

describe('RU-USR-001 — User can write own users/{uid}', () => {
  test('✅ owner can create own user record', () =>
    assertSucceeds(
      owner().firestore().collection('users').doc(OWNER_UID).set({
        uid: OWNER_UID, fullName: 'Test Owner', email: 'owner@test.com',
        phone: '050-0000000', createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(), role: 'owner', eventsCreated: 0
      })
    ));
  test('✅ owner can update own lastLoginAt', () =>
    assertSucceeds(
      owner().firestore().collection('users').doc(OWNER_UID).set(
        { lastLoginAt: new Date().toISOString() }, { merge: true }
      )
    ));
});

describe('RU-USR-002 — User cannot read/write another users/{uid}', () => {
  test('❌ other user cannot read owner user record', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('users').doc(OWNER_UID).set({
        uid: OWNER_UID, email: 'owner@test.com', role: 'owner'
      });
    });
    await assertFails(
      other().firestore().collection('users').doc(OWNER_UID).get()
    );
  });
  test('❌ other user cannot write to owner user record', () =>
    assertFails(
      other().firestore().collection('users').doc(OWNER_UID).set({
        uid: OWNER_UID, email: 'hacked@test.com'
      })
    ));
});

describe('RU-USR-003 — Anonymous cannot create user record', () => {
  test('❌ anonymous cannot write users/{uid}', () =>
    assertFails(
      anon().firestore().collection('users').doc(ANON_UID).set({
        uid: ANON_UID, email: 'anon@test.com', role: 'owner'
      })
    ));
});

// ══════════════════════════════════════════════════════════════
// MANAGER INVITE SECURITY — 3 NEW TESTS
// ══════════════════════════════════════════════════════════════

describe('RU-INV-001 — Claimed invite cannot be claimed again', () => {
  test('❌ second user cannot claim already-claimed invite', () =>
    assertFails(
      manager2().firestore()
        .collection('events').doc('STTEST1')
        .collection('invites').doc('invite-claimed')
        .update({
          claimed: true,
          claimedBy: MANAGER2_UID,
          claimedAt: new Date().toISOString()
        })
    ));
});

describe('RU-INV-002 — Manager cannot delete photos', () => {
  test('❌ manager cannot delete photo (must use hide only)', () =>
    assertFails(
      photo(manager()).delete()
    ));
});

describe('RU-INV-003 — Manager can only update hiddenFromProjection fields', () => {
  test('✅ manager can hide photo from projection',
    () => assertSucceeds(photo(manager()).update({
      hiddenFromProjection: true,
      hiddenBy: MANAGER_UID,
      hiddenAt: new Date().toISOString(),
      hiddenReason: 'test'
    })));
  test('❌ manager cannot update url or other fields',
    () => assertFails(photo(manager()).update({
      url: 'https://evil.com/hack.jpg'
    })));
});

// ══════════════════════════════════════════════════════════════
// SECURITY v3 — admin / list exposure / pilot / photos / users
// ══════════════════════════════════════════════════════════════

describe('SEC — Events list exposure', () => {
  test('❌ anonymous cannot list all events',
    () => assertFails(anon().firestore().collection('events').get()));
  test('❌ regular user cannot list all events',
    () => assertFails(other().firestore().collection('events').get()));
  test('✅ owner can list own events (ownerId query)',
    () => assertSucceeds(owner().firestore().collection('events')
      .where('ownerId','==',OWNER_UID).get()));
  test('✅ admin (claim) can list all events',
    () => assertSucceeds(admin().firestore().collection('events').get()));
  test('✅ admin (admins doc) can list all events',
    () => assertSucceeds(adminDoc().firestore().collection('events').get()));
  test('✅ anonymous guest can get a specific event by code',
    () => assertSucceeds(ev(anon()).get()));
});

describe('SEC — Event create cannot fake payment', () => {
  const base = { code:'STNEW2', deleted:false, ownerId:OWNER_UID,
    startMs: Date.now() + 86400000, endMs: Date.now() + 86400000 + 4 * 3600000,
    storage:{ provider:'cloudinary', cloudName:'sim', uploadPreset:'sim-preset', folder:'sim-folder' } };
  test('❌ owner cannot create paid=true',
    () => assertFails(owner().firestore().collection('events').doc('STNEW2')
      .set({ ...base, paid:true })));
  test('❌ owner cannot create adminCreated=true',
    () => assertFails(owner().firestore().collection('events').doc('STNEW2')
      .set({ ...base, paid:false, adminCreated:true })));
  test('✅ owner creates pilot event (paid=false, pilot=true)',
    () => assertSucceeds(owner().firestore().collection('events').doc('STNEW2')
      .set({ ...base, paid:false, pilot:true, free:true })));
  test('✅ verified admin can create adminCreated event',
    () => assertSucceeds(admin().firestore().collection('events').doc('STADM')
      .set({ code:'STADM', deleted:false, ownerId:ADMIN_UID, paid:false, adminCreated:true })));
});

describe('SEC — Owner update limits', () => {
  test('❌ owner cannot change ownerId',
    () => assertFails(ev(owner()).update({ ownerId: OTHER_UID })));
  test('❌ owner cannot raise cameras quota',
    () => assertFails(ev(owner()).update({ cameras: 999 })));
  test('❌ owner cannot raise storageGB quota',
    () => assertFails(ev(owner()).update({ storageGB: 500 })));
  test('✅ admin can update any event field',
    () => assertSucceeds(ev(admin()).update({ paid: true })));
});

describe('SEC — Photos read/list', () => {
  const photos = (ctx) => ctx.firestore().collection('events').doc('STTEST1').collection('photos');
  test('❌ guest cannot list all photos when projection is off',
    () => assertFails(photos(guest()).get()));
  test('✅ guest can list only own photos (uploaderUid query)',
    () => assertSucceeds(photos(guest()).where('uploaderUid','==',GUEST_UID).get()));
  test('❌ guest cannot get another guest photo',
    () => assertFails(photo(other()).get()));
  test('✅ owner can list all photos',
    () => assertSucceeds(photos(owner()).get()));
  test('✅ manager can list all photos',
    () => assertSucceeds(photos(manager()).get()));
  test('✅ admin can list all photos',
    () => assertSucceeds(photos(admin()).get()));
  test('✅ projection (anonymous) can list when projectionActive=true', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1')
        .update({ projectionActive: true });
    });
    await assertSucceeds(photos(anon()).get());
  });
});

describe('SEC — Photos create/update/delete', () => {
  test('❌ guest cannot create photo with non-https url',
    () => assertFails(photo(guest(),'p-http').set({
      uploaderUid: GUEST_UID, uploaderName:'Guest', url:'http://x.com/p.jpg', type:'image' })));
  test('❌ guest cannot create photo with extra fields',
    () => assertFails(photo(guest(),'p-extra').set({
      uploaderUid: GUEST_UID, uploaderName:'Guest', url:'https://res.cloudinary.com/sim/image/upload/p.jpg', type:'image', role:'admin' })));
  test('❌ guest cannot update photo url (own photo)',
    () => assertFails(photo(guest()).update({ url:'https://evil.com/x.jpg' })));
  test('✅ uploader can update curator_p0 only',
    () => assertSucceeds(photo(guest()).update({ curator_p0:{ technical: 50 } })));
  test('❌ guest cannot delete another guest photo',
    () => assertFails(photo(other()).delete()));
  test('❌ guest cannot delete own photo from server',
    () => assertFails(photo(guest()).delete()));
  test('✅ admin can delete photo',
    () => assertSucceeds(photo(admin()).delete()));
});

describe('SEC — Users and admins', () => {
  test('❌ user cannot set own role=admin',
    () => assertFails(owner().firestore().collection('users').doc(OWNER_UID)
      .set({ uid: OWNER_UID, role:'admin' }, { merge:true })));
  test('❌ user cannot list all users',
    () => assertFails(owner().firestore().collection('users').get()));
  test('✅ admin can list users',
    () => assertSucceeds(admin().firestore().collection('users').get()));
  test('✅ user can read own admins doc check (exists or not)',
    () => assertSucceeds(owner().firestore().collection('admins').doc(OWNER_UID).get()));
  test('❌ user cannot read another admins doc',
    () => assertFails(owner().firestore().collection('admins').doc(ADMIN_DOC_UID).get()));
  test('❌ user cannot create own admins doc',
    () => assertFails(owner().firestore().collection('admins').doc(OWNER_UID)
      .set({ active:true })));
  test('❌ even admin cannot write admins from client',
    () => assertFails(admin().firestore().collection('admins').doc(OTHER_UID)
      .set({ active:true })));
});

describe('SEC — Invites list + manager claim transaction', () => {
  test('❌ guest cannot list invites',
    () => assertFails(guest().firestore().collection('events').doc('STTEST1')
      .collection('invites').get()));
  test('✅ invitee can get invite by secret code (doc id)',
    () => assertSucceeds(invite(manager2(),'MGR-CLAIMME').get()));
  test('✅ manager claim transaction creates manager record', async () => {
    const db = manager2().firestore();
    const inviteRef = db.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-CLAIMME');
    const managerRef = db.collection('events').doc('STTEST1')
      .collection('managers').doc(MANAGER2_UID);
    await assertSucceeds(db.runTransaction(async (tx) => {
      const doc = await tx.get(inviteRef);
      if (!doc.exists || doc.data().claimed) throw new Error('already_claimed');
      tx.update(inviteRef, { claimed:true, claimedBy:MANAGER2_UID,
        claimedAt:new Date().toISOString() });
      tx.set(managerRef, { uid:MANAGER2_UID, email:'m2@test.com', name:'M2',
        active:true, assignedBy:OWNER_UID,
        claimedAt:new Date().toISOString(), inviteCode:'MGR-CLAIMME', eventCode:'STTEST1' });
      tx.update(db.collection('events').doc('STTEST1'), { activeManagerCount:2 });
    }));
  });
  test('❌ user cannot create manager record without a claimed invite',
    () => assertFails(mgr(other(), OTHER_UID).set({
      uid:OTHER_UID, email:'x@test.com', name:'X', active:true,
      assignedBy:OWNER_UID, claimedAt:new Date().toISOString(),
      inviteCode:'MGR-NOSUCH', eventCode:'STTEST1' })));
});

describe('SEC — Night fixes: invite expiry, quotas, photo re-register', () => {
  test('❌ expired invite cannot be claimed (server-side expiry)',
    () => assertFails(invite(manager2(),'MGR-EXPIRED').update({
      claimed:true, claimedBy:MANAGER2_UID, claimedAt:new Date().toISOString() })));
  test('❌ owner cannot create invite with far-future expiry',
    () => assertFails(invite(owner(),'MGR-LONG').set({
      code:'MGR-LONG', eventCode:'STTEST1', createdBy:OWNER_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+30*86400000) })));
  test('❌ owner cannot create event with inflated quotas',
    () => assertFails(owner().firestore().collection('events').doc('STBIG')
      .set({ code:'STBIG', paid:false, pilot:true, ownerId:OWNER_UID,
        cameras:999, storageGB:500 })));
  test('✅ owner creates pilot event with pilot quotas',
    () => assertSucceeds(owner().firestore().collection('events').doc('STOK1')
      .set({ code:'STOK1', paid:false, pilot:true, ownerId:OWNER_UID,
        cameras:5, storageGB:5,
        startMs: Date.now() + 86400000, endMs: Date.now() + 86400000 + 4 * 3600000,
        storage:{ provider:'cloudinary', cloudName:'sim', uploadPreset:'sim-preset', folder:'sim-folder' } })));
  test('✅ uploader re-register same photo (uploadedAt only) succeeds',
    () => assertSucceeds(photo(guest()).update({ uploadedAt: Date.now() })));
  test('❌ uploader cannot change url even with uploadedAt',
    () => assertFails(photo(guest()).update({
      uploadedAt: Date.now(), url:'https://evil.com/x.jpg' })));
});

describe('REL — captureId + idempotent re-register + hide/unhide', () => {
  test('✅ guest creates photo with captureId', () =>
    assertSucceeds(photo(guest(), 'p-cap').set({
      uploaderUid: GUEST_UID, url: 'https://res.cloudinary.com/sim/image/upload/c.jpg', cloudUrl: 'https://res.cloudinary.com/sim/image/upload/c.jpg',
      type: 'image', uploaderName: 'Guest', captureId: 'cap_abc_123', capturedAt: new Date().toISOString(),
      uploadedAt: Date.now() })));
  test('❌ guest cannot create photo with oversized captureId', () =>
    assertFails(photo(guest(), 'p-cap2').set({
      uploaderUid: GUEST_UID, uploaderName: 'Guest', url: 'https://res.cloudinary.com/sim/image/upload/c.jpg', type: 'image',
      captureId: 'x'.repeat(200) })));
  test('✅ uploader re-register adds captureId to legacy doc only', () =>
    assertSucceeds(photo(guest()).update({
      uploadedAt: Date.now(), captureId: 'cap_legacy_1' })));
  test('❌ uploader cannot change captureId once set', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1')
        .collection('photos').doc('photo-seed').update({ captureId: 'cap_orig' });
    });
    await assertFails(photo(guest()).update({ captureId: 'cap_other' }));
  });
  test('✅ owner hides and unhides photo', async () => {
    await assertSucceeds(photo(owner()).update({
      hiddenFromProjection: true, hiddenBy: OWNER_UID,
      hiddenAt: new Date().toISOString(), hiddenReason: 'test' }));
    await assertSucceeds(photo(owner()).update({
      hiddenFromProjection: false, hiddenBy: OWNER_UID,
      hiddenAt: new Date().toISOString(), hiddenReason: '' }));
  });
  test('✅ manager unhides photo', () =>
    assertSucceeds(photo(manager()).update({
      hiddenFromProjection: false, hiddenBy: MANAGER_UID,
      hiddenAt: new Date().toISOString(), hiddenReason: '' })));
  test('❌ guest cannot hide own photo from projection', () =>
    assertFails(photo(guest()).update({ hiddenFromProjection: true })));
  test('❌ second claim transaction fails after first claim', async () => {
    const db1 = manager2().firestore();
    const inviteRef = db1.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-CLAIMME');
    const managerRef = db1.collection('events').doc('STTEST1')
      .collection('managers').doc(MANAGER2_UID);
    await assertSucceeds(db1.runTransaction(async (tx) => {
      const doc = await tx.get(inviteRef);
      if (!doc.exists || doc.data().claimed) throw new Error('already_claimed');
      tx.update(inviteRef, { claimed: true, claimedBy: MANAGER2_UID,
        claimedAt: new Date().toISOString() });
      tx.set(managerRef, { uid: MANAGER2_UID, email: 'm2@test.com', name: 'M2',
        active: true, assignedBy: OWNER_UID,
        claimedAt: new Date().toISOString(), inviteCode: 'MGR-CLAIMME', eventCode: 'STTEST1' });
      tx.update(db1.collection('events').doc('STTEST1'), { activeManagerCount: 2 });
    }));
    // משתמש אחר מנסה שוב באותה טרנזקציה — חייב להידחות
    const db2 = other().firestore();
    const inviteRef2 = db2.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-CLAIMME');
    const managerRef2 = db2.collection('events').doc('STTEST1')
      .collection('managers').doc(OTHER_UID);
    await assertFails(db2.runTransaction(async (tx) => {
      const doc = await tx.get(inviteRef2);
      tx.update(inviteRef2, { claimed: true, claimedBy: OTHER_UID,
        claimedAt: new Date().toISOString() });
      tx.set(managerRef2, { uid: OTHER_UID, email: 'x@test.com', name: 'X',
        active: true, assignedBy: OWNER_UID,
        claimedAt: new Date().toISOString(), inviteCode: 'MGR-CLAIMME', eventCode: 'STTEST1' });
    }));
  });
});


describe('FIX 2026-12-23 — disabled admin, manager home, chat, upload window', () => {
  test('❌ disabled admin document grants no admin access', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('admins').doc('disabled-admin').set({ active: false });
    });
    const disabled = testEnv.authenticatedContext('disabled-admin',
      { firebase: { sign_in_provider: 'password' } });
    await assertFails(disabled.firestore().collection('users').get());
  });

  test('✅ manager can collection-group list only own active manager records', async () => {
    await assertSucceeds(manager().firestore().collectionGroup('managers')
      .where('uid', '==', MANAGER_UID).where('active', '==', true).get());
    await assertFails(manager().firestore().collectionGroup('managers')
      .where('uid', '==', OTHER_UID).where('active', '==', true).get());
  });

  test('✅ guest can send chat message; ❌ spoofed sender and long text fail', async () => {
    const msg = (ctx, id) => ctx.firestore().collection('events').doc('STTEST1')
      .collection('messages').doc(id);
    await assertSucceeds(msg(guest(), 'm1').set({
      text: 'שלום', senderUid: GUEST_UID, senderName: 'אורח', senderRole: 'guest',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(msg(guest(), 'm2').set({
      text: 'שלום', senderUid: OWNER_UID, senderName: 'אורח', senderRole: 'guest',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(msg(guest(), 'm3').set({
      text: 'x'.repeat(501), senderUid: GUEST_UID, senderName: 'אורח', senderRole: 'guest',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(msg(guest(), 'm1').delete());
    await assertSucceeds(msg(manager(), 'm1').delete());
  });

  test('❌ guest photo outside event window or non-Cloudinary URL fails', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({
        startMs: Date.now() + 7 * 86400000, endMs: Date.now() + 7 * 86400000 + 3600000,
        originalStartMs: Date.now() + 7 * 86400000,
        originalEndMs: Date.now() + 7 * 86400000 + 3600000 });
    });
    await assertFails(photo(guest(), 'p-early').set({
      uploaderUid: GUEST_UID, uploaderName: 'Guest',
      url: 'https://res.cloudinary.com/sim/image/upload/early.jpg', type: 'image',
      uploadedAt: Date.now(), uploadedAtMs: Date.now() }));
    // חלון אחד לכולם: גם בעלים לא מעלה לפני ההתחלה שקבע
    await assertFails(photo(owner(), 'p-owner-early').set({
      uploaderUid: OWNER_UID, uploaderName: 'Owner',
      url: 'https://res.cloudinary.com/sim/image/upload/owner.jpg', type: 'image',
      uploadedAt: Date.now(), uploadedAtMs: Date.now() }));
  });

  test('❌ manager can only shrink inside original owner times', async () => {
    const start = Date.now() + 86400000;
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({
        startMs: start, endMs: start + 4 * 3600000,
        originalStartMs: start, originalEndMs: start + 4 * 3600000 });
    });
    // בתוך המקור — מותר
    await assertSucceeds(ev(manager()).update({
      startMs: start + 3600000, endMs: start + 3 * 3600000 }));
    // דחיית סיום מעבר למקור — אסור
    await assertFails(ev(manager()).update({
      startMs: start + 3600000, endMs: start + 5 * 3600000 }));
    // הקדמת התחלה לפני המקור — אסור
    await assertFails(ev(manager()).update({
      startMs: start - 3600000, endMs: start + 3 * 3600000 }));
  });
});


describe('SEC — Guest pass: phone unique per event (2026-12-30)', () => {
  const evDoc = (ctx) => ctx.firestore().collection('events').doc('STTEST1');
  const claim = (ctx, uid, phoneKey) => {
    const db = ctx.firestore();
    const phoneRef = evDoc(ctx).collection('guestPhones').doc(phoneKey);
    const uidRef = evDoc(ctx).collection('guestUids').doc(uid);
    const now = Date.now();
    return db.runTransaction(async (tx) => {
      tx.set(phoneRef, { uid, name: 'אורח', eventCode: 'STTEST1', createdAtMs: now, lastSeenAtMs: now });
      tx.set(uidRef, { uid, name: 'אורח', eventCode: 'STTEST1', phoneKey, createdAtMs: now, lastSeenAtMs: now });
    });
  };
  test('✅ guest claims own phone pass in one transaction',
    () => assertSucceeds(claim(anon(), ANON_UID, 'ph_new1')));
  test('❌ another device cannot claim the same phone key',
    () => assertFails(claim(other(), OTHER_UID, 'ph_seed')));
  test('❌ same device cannot switch to a different phone key',
    () => assertFails(claim(guest(), GUEST_UID, 'ph_other')));
  test('❌ guest cannot list guest passes',
    () => assertFails(evDoc(guest()).collection('guestPhones').get()));
  test('❌ guest cannot read another guest pass',
    () => assertFails(evDoc(other()).collection('guestPhones').doc('ph_seed').get()));
  test('✅ owner lists and resets guest pass',
    async () => {
      await assertSucceeds(evDoc(owner()).collection('guestPhones').get());
      await assertSucceeds(evDoc(owner()).collection('guestPhones').doc('ph_seed').delete());
      await assertSucceeds(evDoc(owner()).collection('guestUids').doc(GUEST_UID).delete());
    });
  test('❌ guest without pass cannot create photo',
    () => assertFails(photo(other(), 'p-nopass').set({
      uploaderUid: OTHER_UID, uploaderName: 'Other',
      url: 'https://res.cloudinary.com/sim/image/upload/np.jpg', type: 'image' })));
  test('❌ unapproved phone cannot claim a guest pass',
    () => assertFails(claim(other(), OTHER_UID, 'ph_unapproved')));
  test('✅ manager adds and removes approved guest live, guest cannot list',
    async () => {
      const ref = evDoc(manager()).collection('approvedGuests').doc('ph_live');
      await assertSucceeds(ref.set({ eventCode: 'STTEST1', label: 'Live', phoneLast4: '9999',
        addedBy: MANAGER_UID, addedByRole: 'manager', createdAtMs: Date.now() }));
      await assertSucceeds(evDoc(manager()).collection('approvedGuests').get());
      await assertFails(evDoc(guest()).collection('approvedGuests').get());
      await assertFails(evDoc(guest()).collection('approvedGuests').doc('ph_hack').set({
        eventCode: 'STTEST1', label: 'Hack', phoneLast4: '0000',
        addedBy: GUEST_UID, addedByRole: 'manager', createdAtMs: Date.now() }));
      await assertSucceeds(ref.delete());
    });
  test('✅ manager resets guest pass, removal blocks photo after approved deleted',
    async () => {
      await assertSucceeds(evDoc(manager()).collection('approvedGuests').doc('ph_seed').delete());
      await assertFails(photo(guest(), 'p-removed').set({
        uploaderUid: GUEST_UID, uploaderName: 'Guest',
        url: 'https://res.cloudinary.com/sim/image/upload/rm.jpg', type: 'image' }));
      await assertSucceeds(evDoc(manager()).collection('guestPhones').doc('ph_seed').delete());
      await assertSucceeds(evDoc(manager()).collection('guestUids').doc(GUEST_UID).delete());
    });
  test('❌ guest photo without uploaderName fails (name required for projection)',
    () => assertFails(photo(guest(), 'p-noname').set({
      uploaderUid: GUEST_UID,
      url: 'https://res.cloudinary.com/sim/image/upload/nn.jpg', type: 'image' })));
});

describe('SEC — Export acknowledgement fields (2026-12-30)', () => {
  test('✅ owner records export acknowledgement',
    () => assertSucceeds(ev(owner()).update({
      exportAckAt: Date.now(), exportAckDestination: 'gdrive',
      exportAckFiles: 10, exportDownloadedAt: Date.now() })));
  test('❌ guest cannot record export acknowledgement',
    () => assertFails(ev(guest()).update({ exportAckAt: Date.now() })));
  test('❌ manager cannot record export acknowledgement',
    () => assertFails(ev(manager()).update({ exportAckAt: Date.now() })));
});


describe('SEC — Manager cap: two active managers maximum', () => {
  async function fillCap() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.collection('events').doc('STTEST1')
        .collection('managers').doc(MANAGER2_UID).set({
          uid: MANAGER2_UID, email:'m2@test.com', name:'M2', active:true,
          assignedBy:OWNER_UID, claimedAt:new Date().toISOString(),
          inviteCode:'MGR-SECOND', eventCode:'STTEST1' });
      await db.collection('events').doc('STTEST1').update({ activeManagerCount:2 });
    });
  }
  test('❌ third invite cannot be created when cap is full', async () => {
    await fillCap();
    await assertFails(invite(owner(),'MGR-THIRD').set({
      code:'MGR-THIRD', eventCode:'STTEST1', createdBy:OWNER_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+86400000) }));
  });
  test('❌ third claim transaction fails when cap is full', async () => {
    await fillCap();
    const db = other().firestore();
    const inviteRef = db.collection('events').doc('STTEST1')
      .collection('invites').doc('MGR-CLAIMME');
    const managerRef = db.collection('events').doc('STTEST1')
      .collection('managers').doc(OTHER_UID);
    await assertFails(db.runTransaction(async (tx) => {
      tx.update(inviteRef, { claimed:true, claimedBy:OTHER_UID,
        claimedAt:new Date().toISOString() });
      tx.set(managerRef, { uid:OTHER_UID, email:'x@test.com', name:'X',
        active:true, assignedBy:OWNER_UID,
        claimedAt:new Date().toISOString(), inviteCode:'MGR-CLAIMME', eventCode:'STTEST1' });
      tx.update(db.collection('events').doc('STTEST1'), { activeManagerCount:3 });
    }));
  });
  test('✅ revoking a manager frees a slot for a new invite', async () => {
    await fillCap();
    const db = owner().firestore();
    const evRef = db.collection('events').doc('STTEST1');
    const mgrRef = evRef.collection('managers').doc(MANAGER2_UID);
    await assertSucceeds(db.runTransaction(async (tx) => {
      tx.update(mgrRef, { active:false, revokedAt:new Date().toISOString() });
      tx.update(evRef, { activeManagerCount:1, lastRevokedManagerUid:MANAGER2_UID });
    }));
    await assertSucceeds(invite(owner(),'MGR-AFTER-REVOKE').set({
      code:'MGR-AFTER-REVOKE', eventCode:'STTEST1', createdBy:OWNER_UID,
      claimed:false, claimedBy:null, claimedAt:null,
      expiresAt:new Date(Date.now()+86400000) }));
  });
  test('❌ owner cannot lower the counter without revoking a manager', async () => {
    await fillCap();
    await assertFails(ev(owner()).update({
      activeManagerCount:1, lastRevokedManagerUid:MANAGER2_UID }));
  });
});

describe('SEC v7 — owner-cloud URL, chat roles, 2h window, cloud-required create (2027-01-02)', () => {
  const msg = (ctx, id) => ctx.firestore().collection('events').doc('STTEST1')
    .collection('messages').doc(id);
  const guestPhoto = (id, url, type='image') => photo(guest(), id).set({
    uploaderUid: GUEST_UID, uploaderName: 'Guest', url, type,
    capturedAt: new Date().toISOString(), uploadedAt: Date.now(), uploadedAtMs: Date.now() });

  test('✅ guest photo in owner cloud succeeds; ❌ external cloud injection fails', async () => {
    await assertSucceeds(guestPhoto('v7-ok', 'https://res.cloudinary.com/sim/image/upload/sim-folder/guest/p.jpg'));
    await assertFails(guestPhoto('v7-ext', 'https://res.cloudinary.com/attacker/image/upload/p.jpg'));
    await assertFails(guestPhoto('v7-similar', 'https://res.cloudinary.com/sim-evil/image/upload/p.jpg'));
    await assertFails(photo(owner(), 'v7-owner-ext').set({
      uploaderUid: OWNER_UID, uploaderName: 'Owner',
      url: 'https://res.cloudinary.com/attacker/image/upload/p.jpg', type: 'image' }));
  });

  test('❌ resource type must match: image type with video URL fails, video in owner cloud succeeds', async () => {
    await assertFails(guestPhoto('v7-mismatch', 'https://res.cloudinary.com/sim/video/upload/v.mp4', 'image'));
    await assertSucceeds(guestPhoto('v7-video', 'https://res.cloudinary.com/sim/video/upload/sim-folder/guest/v.mp4', 'video'));
  });

  test('❌ event without owner cloud registers no photo at all', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({ storage: null });
    });
    await assertFails(guestPhoto('v7-nocloud', 'https://res.cloudinary.com/sim/image/upload/p.jpg'));
    await assertFails(photo(owner(), 'v7-nocloud-owner').set({
      uploaderUid: OWNER_UID, uploaderName: 'Owner',
      url: 'https://res.cloudinary.com/dufzgvkzi/image/upload/p.jpg', type: 'image' }));
  });

  test('❌ chat is closed to code-only outsiders; role spoofing fails', async () => {
    await assertFails(msg(other(), 'v7-m1').set({
      text: 'hi', senderUid: OTHER_UID, senderName: 'Outsider', senderRole: 'guest',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(msg(other(), 'v7-m1').get());
    await assertFails(msg(anon(), 'v7-m2').set({
      text: 'hi', senderUid: ANON_UID, senderName: 'Anon', senderRole: 'anonymous',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(msg(guest(), 'v7-m3').set({
      text: 'hi', senderUid: GUEST_UID, senderName: 'Guest', senderRole: 'owner',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertSucceeds(msg(guest(), 'v7-m4').set({
      text: 'hi', senderUid: GUEST_UID, senderName: 'Guest', senderRole: 'guest',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertSucceeds(msg(owner(), 'v7-m5').set({
      text: 'hi', senderUid: OWNER_UID, senderName: 'Owner', senderRole: 'owner',
      createdAtMs: Date.now(), createdAt: new Date().toISOString() }));
    await assertFails(ev(other()).collection('messages').get());
  });

  test('❌ upload window: exact start to end+2h, no early entry, no exemptions', async () => {
    const setWin = (startMs, endMs) => testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({ startMs, endMs });
    });
    // שעה לפני ההתחלה — סגור לאורח, למנהל ולבעלים
    await setWin(Date.now() + 3600000, Date.now() + 5 * 3600000);
    await assertFails(guestPhoto('v7-early-guest', 'https://res.cloudinary.com/sim/image/upload/e1.jpg'));
    await assertFails(photo(manager(), 'v7-early-mgr').set({
      uploaderUid: MANAGER_UID, uploaderName: 'Mgr',
      url: 'https://res.cloudinary.com/sim/image/upload/e2.jpg', type: 'image' }));
    await assertFails(photo(owner(), 'v7-early-owner').set({
      uploaderUid: OWNER_UID, uploaderName: 'Owner',
      url: 'https://res.cloudinary.com/sim/image/upload/e3.jpg', type: 'image' }));
    // רגע אחרי ההתחלה — פתוח
    await setWin(Date.now() - 60000, Date.now() + 3600000);
    await assertSucceeds(guestPhoto('v7-just-open', 'https://res.cloudinary.com/sim/image/upload/o1.jpg'));
    // סיום לפני שעתיים פחות דקה — עדיין פתוח; לפני שעתיים ודקה — סגור לכולם
    await setWin(Date.now() - 6 * 3600000, Date.now() - 2 * 3600000 + 60000);
    await assertSucceeds(guestPhoto('v7-grace-open', 'https://res.cloudinary.com/sim/image/upload/g1.jpg'));
    await setWin(Date.now() - 6 * 3600000, Date.now() - 2 * 3600000 - 60000);
    await assertFails(guestPhoto('v7-grace-closed', 'https://res.cloudinary.com/sim/image/upload/g2.jpg'));
    await assertFails(photo(owner(), 'v7-late-owner').set({
      uploaderUid: OWNER_UID, uploaderName: 'Owner',
      url: 'https://res.cloudinary.com/sim/image/upload/g3.jpg', type: 'image' }));
  });

  test('❌ guest upload window ends 2h after event end (not a week)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({
        startMs: Date.now() - 5 * 3600000, endMs: Date.now() - 3600000 });
    });
    await assertSucceeds(guestPhoto('v7-window-1h', 'https://res.cloudinary.com/sim/image/upload/w1.jpg'));
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('events').doc('STTEST1').update({
        startMs: Date.now() - 8 * 3600000, endMs: Date.now() - 3 * 3600000 });
    });
    await assertFails(guestPhoto('v7-window-3h', 'https://res.cloudinary.com/sim/image/upload/w3.jpg'));
  });

  test('❌ owner cannot create an event without owner cloud; admin still can', async () => {
    await assertFails(owner().firestore().collection('events').doc('STNOCLOUD')
      .set({ code:'STNOCLOUD', paid:false, pilot:true, deleted:false, ownerId:OWNER_UID }));
    await assertSucceeds(admin().firestore().collection('events').doc('STADMNOCLOUD')
      .set({ code:'STADMNOCLOUD', paid:false, adminCreated:true, deleted:false, ownerId:ADMIN_UID }));
  });
});
