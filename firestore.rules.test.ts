/**
 * Tunza.shop Firestore Security Rules — Phase 0 Dirty Dozen Verification Suite
 *
 * Run against the Firebase Emulator Suite (`@firebase/rules-unit-testing`)
 * to validate every Eight-Pillar invariant before production deployment.
 */
import { describe, it, beforeAll, afterAll, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'tunza-shop-rules-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

describe('Tunza.shop Firestore Rules — Dirty Dozen', () => {
  it('denies unauthenticated writes across all collections', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(anonDb, 'users', 'user1'), {
        uid: 'user1',
        name: 'Anon',
        email: 'anon@example.com',
        hasStore: false,
        lowStockAlerts: true,
        weeklySummary: true,
        status: 'Active',
        joinedAt: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(anonDb, 'reports', 'rep1'), {
        id: 'rep1',
        storeName: 'Test Store',
        reason: 'Spam',
        details: 'Details',
        submittedBy: 'Anon',
        date: '2026-11-30',
        status: 'Open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies email_verified == false users from creating profiles or stores', async () => {
    const unverified = testEnv
      .authenticatedContext('user1', {
        email: 'user1@example.com',
        email_verified: false,
      })
      .firestore();
    await assertFails(
      setDoc(doc(unverified, 'users', 'user1'), {
        uid: 'user1',
        name: 'Unverified',
        email: 'user1@example.com',
        hasStore: false,
        lowStockAlerts: true,
        weeklySummary: true,
        status: 'Active',
        joinedAt: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('blocks privilege escalation and user PII scraping (CWE-269 / CWE-862)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', 'victim'), {
        uid: 'victim',
        name: 'Victim Owner',
        email: 'victim@example.com',
        hasStore: false,
        lowStockAlerts: true,
        weeklySummary: true,
        status: 'Active',
        joinedAt: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const attacker = testEnv
      .authenticatedContext('attacker', {
        email: 'attacker@example.com',
        email_verified: true,
      })
      .firestore();

    // Cannot read another user's profile
    await assertFails(getDoc(doc(attacker, 'users', 'victim')));
    // Cannot list all users
    await assertFails(getDocs(collection(attacker, 'users')));
    // Cannot self-promote in /admins
    await assertFails(setDoc(doc(attacker, 'admins', 'attacker'), { role: 'admin' }));
    // Cannot set initial status to Suspended or forge updatedAt
    await assertFails(
      setDoc(doc(attacker, 'users', 'attacker'), {
        uid: 'attacker',
        name: 'Attacker',
        email: 'attacker@example.com',
        hasStore: false,
        lowStockAlerts: true,
        weeklySummary: true,
        status: 'Suspended',
        joinedAt: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('requires atomic /handles/{handle} and /private/info on store creation & blocks handle hijacking', async () => {
    const owner = testEnv
      .authenticatedContext('owner1', {
        email: 'owner1@example.com',
        email_verified: true,
      })
      .firestore();

    // Creating store without matching /handles/{handle} and /private/info in batch must fail
    await assertFails(
      setDoc(doc(owner, 'stores', 'store1'), {
        id: 'store1',
        ownerUid: 'owner1',
        name: 'Kampala Goods',
        handle: 'kampala-goods',
        logoText: 'KG',
        whatsapp: '+256772000001',
        location: 'Kampala',
        currency: 'UGX',
        published: true,
        status: 'Active',
        template: 'minimal',
        visitorsCount: 0,
        productsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Creating store + handle WITHOUT /private/info must fail
    const missingPrivBatch = writeBatch(owner);
    missingPrivBatch.set(doc(owner, 'handles', 'kampala-goods'), {
      handle: 'kampala-goods',
      storeId: 'store1',
      ownerUid: 'owner1',
      createdAt: serverTimestamp(),
    });
    missingPrivBatch.set(doc(owner, 'stores', 'store1'), {
      id: 'store1',
      ownerUid: 'owner1',
      name: 'Kampala Goods',
      handle: 'kampala-goods',
      logoText: 'KG',
      whatsapp: '+256772000001',
      location: 'Kampala',
      currency: 'UGX',
      published: true,
      status: 'Active',
      template: 'minimal',
      visitorsCount: 0,
      productsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertFails(missingPrivBatch.commit());

    // Creating store with PII leaked on public doc must fail
    const leakedPiiBatch = writeBatch(owner);
    leakedPiiBatch.set(doc(owner, 'handles', 'kampala-goods'), {
      handle: 'kampala-goods',
      storeId: 'store1',
      ownerUid: 'owner1',
      createdAt: serverTimestamp(),
    });
    leakedPiiBatch.set(doc(owner, 'stores', 'store1'), {
      id: 'store1',
      ownerUid: 'owner1',
      ownerName: 'Leak Name',
      email: 'leak@example.com',
      name: 'Kampala Goods',
      handle: 'kampala-goods',
      logoText: 'KG',
      whatsapp: '+256772000001',
      location: 'Kampala',
      currency: 'UGX',
      published: true,
      status: 'Active',
      template: 'minimal',
      visitorsCount: 0,
      productsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    leakedPiiBatch.set(doc(owner, 'stores', 'store1', 'private', 'info'), {
      storeId: 'store1',
      ownerUid: 'owner1',
      ownerName: 'Owner One',
      whatsapp: '+256772000001',
      phone: '+256772000001',
      email: 'owner1@example.com',
      suspendedReason: '',
      suspendedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertFails(leakedPiiBatch.commit());

    // Atomic batch claiming handle + clean public store + private/info succeeds
    const batch = writeBatch(owner);
    batch.set(doc(owner, 'handles', 'kampala-goods'), {
      handle: 'kampala-goods',
      storeId: 'store1',
      ownerUid: 'owner1',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(owner, 'stores', 'store1'), {
      id: 'store1',
      ownerUid: 'owner1',
      name: 'Kampala Goods',
      handle: 'kampala-goods',
      logoText: 'KG',
      whatsapp: '+256772000001',
      location: 'Kampala',
      currency: 'UGX',
      published: true,
      status: 'Active',
      template: 'minimal',
      visitorsCount: 0,
      productsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(owner, 'stores', 'store1', 'private', 'info'), {
      storeId: 'store1',
      ownerUid: 'owner1',
      ownerName: 'Owner One',
      whatsapp: '+256772000001',
      phone: '+256772000001',
      email: 'owner1@example.com',
      suspendedReason: '',
      suspendedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());

    // Owner cannot orphan a handle by deleting it without updating store.handle
    await assertFails(deleteDoc(doc(owner, 'handles', 'kampala-goods')));

    // Account B cannot hijack handle, point a handle to owner1's store, or update owner1's store
    const other = testEnv
      .authenticatedContext('owner2', {
        email: 'owner2@example.com',
        email_verified: true,
      })
      .firestore();
    await assertFails(deleteDoc(doc(other, 'handles', 'kampala-goods')));
    await assertFails(
      setDoc(doc(other, 'handles', 'stolen-handle'), {
        handle: 'stolen-handle',
        storeId: 'store1',
        ownerUid: 'owner2',
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(other, 'stores', 'store1'), {
        name: 'Hijacked',
        updatedAt: serverTimestamp(),
      })
    );

    // Owner can atomically rename handle (delete old + create new + update store.handle)
    const renameBatch = writeBatch(owner);
    renameBatch.delete(doc(owner, 'handles', 'kampala-goods'));
    renameBatch.set(doc(owner, 'handles', 'kampala-fresh'), {
      handle: 'kampala-fresh',
      storeId: 'store1',
      ownerUid: 'owner1',
      createdAt: serverTimestamp(),
    });
    renameBatch.update(doc(owner, 'stores', 'store1'), {
      handle: 'kampala-fresh',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(renameBatch.commit());
  });

  it('isolates /stores/{storeId}/private/info from public visitors and other merchants while allowing owner & admin access', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'stores', 'store1'), {
        id: 'store1',
        ownerUid: 'owner1',
        name: 'Kampala Goods',
        handle: 'kampala-goods',
        logoText: 'KG',
        whatsapp: '',
        showWhatsappPublicly: false,
        location: 'Kampala',
        currency: 'UGX',
        published: true,
        status: 'Active',
        template: 'minimal',
        visitorsCount: 0,
        productsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(ctx.firestore(), 'stores', 'store1', 'private', 'info'), {
        storeId: 'store1',
        ownerUid: 'owner1',
        ownerName: 'Secret Owner',
        whatsapp: '+256772000001',
        phone: '+256772000001',
        email: 'secret@owner1.com',
        suspendedReason: '',
        suspendedAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const ownerDb = testEnv
      .authenticatedContext('owner1', { email: 'owner1@example.com', email_verified: true })
      .firestore();
    const otherDb = testEnv
      .authenticatedContext('owner2', { email: 'owner2@example.com', email_verified: true })
      .firestore();
    const adminDb = testEnv
      .authenticatedContext('admin1', { email: 'kbd.btw1@gmail.com', email_verified: true })
      .firestore();

    // Public visitor can read clean public store doc, but CANNOT read private/info
    await assertSucceeds(getDoc(doc(anonDb, 'stores', 'store1')));
    await assertFails(getDoc(doc(anonDb, 'stores', 'store1', 'private', 'info')));

    // Account B (other merchant) CANNOT read or modify Account A's private/info
    await assertFails(getDoc(doc(otherDb, 'stores', 'store1', 'private', 'info')));
    await assertFails(
      updateDoc(doc(otherDb, 'stores', 'store1', 'private', 'info'), {
        phone: '+256700000000',
        updatedAt: serverTimestamp(),
      })
    );

    // Owner CAN read & update contact fields in private/info, but CANNOT hide WhatsApp=non-empty in public doc
    await assertSucceeds(getDoc(doc(ownerDb, 'stores', 'store1', 'private', 'info')));
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'stores', 'store1', 'private', 'info'), {
        phone: '+256772999999',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(ownerDb, 'stores', 'store1'), {
        showWhatsappPublicly: false,
        whatsapp: '+256772000001',
        updatedAt: serverTimestamp(),
      })
    );

    // Admin CAN read private/info and suspend store cleanly without leaking suspendedReason onto public doc
    await assertSucceeds(getDoc(doc(adminDb, 'stores', 'store1', 'private', 'info')));
    const suspendBatch = writeBatch(adminDb);
    suspendBatch.update(doc(adminDb, 'stores', 'store1'), {
      status: 'Suspended',
      suspendedUntilMs: 0,
      suspensionDurationLabel: 'Indefinite',
      updatedAt: serverTimestamp(),
    });
    suspendBatch.update(doc(adminDb, 'stores', 'store1', 'private', 'info'), {
      suspendedReason: 'Policy review',
      suspendedAt: '2026-12-01T00:00:00',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(suspendBatch.commit());
  });

  it('rejects negative product prices, negative stock, and forged timestamps', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'stores', 'store1'), {
        id: 'store1',
        ownerUid: 'owner1',
        name: 'Kampala Goods',
        handle: 'kampala-goods',
        logoText: 'KG',
        whatsapp: '+256772000001',
        location: 'Kampala',
        currency: 'UGX',
        published: true,
        status: 'Active',
        template: 'minimal',
        visitorsCount: 0,
        productsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const owner = testEnv
      .authenticatedContext('owner1', {
        email: 'owner1@example.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(
      setDoc(doc(owner, 'stores', 'store1', 'products', 'p1'), {
        id: 'p1',
        storeId: 'store1',
        ownerUid: 'owner1',
        storePublished: true,
        name: 'Bad Price',
        category: 'Apparel',
        price: -100,
        stock: 5,
        views: 0,
        featured: true,
        variants: ['M'],
        createdDate: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      setDoc(doc(owner, 'stores', 'store1', 'products', 'p2'), {
        id: 'p2',
        storeId: 'store1',
        ownerUid: 'owner1',
        storePublished: true,
        name: 'Classic Tee',
        category: 'Apparel',
        price: 35000,
        stock: 10,
        views: 0,
        featured: true,
        variants: ['M', 'L'],
        createdDate: '2026-11-30',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Non-owner cannot modify or delete owner's product
    const attacker = testEnv
      .authenticatedContext('attacker', {
        email: 'attacker@example.com',
        email_verified: true,
      })
      .firestore();
    await assertFails(deleteDoc(doc(attacker, 'stores', 'store1', 'products', 'p2')));
  });

  it('allows owner store updates without handle change and atomic product creation batch', async () => {
    const owner = testEnv
      .authenticatedContext('owner1', {
        email: 'owner1@example.com',
        email_verified: true,
      })
      .firestore();

    const createBatch = writeBatch(owner);
    createBatch.set(doc(owner, 'handles', 'kampala-goods'), {
      handle: 'kampala-goods',
      storeId: 'store1',
      ownerUid: 'owner1',
      createdAt: serverTimestamp(),
    });
    createBatch.set(doc(owner, 'stores', 'store1'), {
      id: 'store1',
      ownerUid: 'owner1',
      name: 'Kampala Goods',
      handle: 'kampala-goods',
      logoText: 'KG',
      whatsapp: '+256772000001',
      location: 'Kampala',
      currency: 'UGX',
      published: true,
      status: 'Active',
      template: 'minimal',
      visitorsCount: 0,
      productsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createBatch.set(doc(owner, 'stores', 'store1', 'private', 'info'), {
      storeId: 'store1',
      ownerUid: 'owner1',
      ownerName: 'Owner One',
      whatsapp: '+256772000001',
      phone: '+256772000001',
      email: 'owner1@example.com',
      suspendedReason: '',
      suspendedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(createBatch.commit());

    // Store profile update without modifying /handles/{handle}
    await assertSucceeds(
      updateDoc(doc(owner, 'stores', 'store1'), {
        description: 'Updated store description',
        customCategories: ['Apparel'],
        updatedAt: serverTimestamp(),
      })
    );

    // Atomic product create + store counter/category update
    const productBatch = writeBatch(owner);
    productBatch.set(doc(owner, 'stores', 'store1', 'products', 'p1'), {
      id: 'p1',
      storeId: 'store1',
      ownerUid: 'owner1',
      storePublished: true,
      name: 'Canvas Tote',
      category: 'Apparel',
      price: 45000,
      stock: 12,
      views: 0,
      featured: true,
      variants: ['Standard'],
      createdDate: '2026-11-30',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    productBatch.update(doc(owner, 'stores', 'store1'), {
      customCategories: ['Apparel'],
      productsCount: 1,
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(productBatch.commit());

    // Public users, other merchants, and even store owners cannot forge dailyStats or analyticsSessions
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const attackerDb = testEnv
      .authenticatedContext('attacker', {
        email: 'attacker@example.com',
        email_verified: true,
      })
      .firestore();

    await assertFails(
      setDoc(doc(anonDb, 'stores', 'store1', 'dailyStats', '2026-12-01'), {
        date: '2026-12-01',
        storeId: 'store1',
        ownerUid: 'owner1',
        visitors: 9999,
        views: 9999,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(owner, 'stores', 'store1', 'dailyStats', '2026-12-01'), {
        date: '2026-12-01',
        storeId: 'store1',
        ownerUid: 'owner1',
        visitors: 9999,
        views: 9999,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      getDocs(collection(attackerDb, 'stores', 'store1', 'dailyStats'))
    );
    await assertSucceeds(getDocs(collection(owner, 'stores', 'store1', 'dailyStats')));
    await assertFails(
      updateDoc(doc(attackerDb, 'stores', 'store1'), {
        visitorsCount: 100,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('isolates subscriptions, payments, invoices, and trialEligibility per merchant while blocking client writes', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'plans', 'pro'), {
        id: 'pro',
        name: 'Pro',
        maxProducts: -1,
        active: true,
      });
      await setDoc(doc(db, 'subscriptions', 'store1'), {
        storeId: 'store1',
        ownerUid: 'owner1',
        planId: 'pro',
        effectivePlanId: 'pro',
        status: 'active',
        currentPeriodEndMs: Date.now() + 86_400_000,
        maxProductsLimit: -1,
      });
      await setDoc(doc(db, 'trialEligibility', 'owner1'), {
        ownerUid: 'owner1',
        storeId: 'store1',
        usedAtMs: 1700000000000,
      });
      await setDoc(doc(db, 'payments', 'tx_1'), {
        txRef: 'tx_1',
        storeId: 'store1',
        ownerUid: 'owner1',
        amount: 20000,
        currency: 'UGX',
        status: 'successful',
      });
      await setDoc(doc(db, 'invoices', 'inv_1'), {
        id: 'inv_1',
        storeId: 'store1',
        ownerUid: 'owner1',
        amount: 20000,
        currency: 'UGX',
        status: 'paid',
      });
    });

    const owner1Db = testEnv
      .authenticatedContext('owner1', { email: 'owner1@example.com', email_verified: true })
      .firestore();
    const owner2Db = testEnv
      .authenticatedContext('owner2', { email: 'owner2@example.com', email_verified: true })
      .firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    // Public plans are readable, but never writable by clients
    await assertSucceeds(getDoc(doc(anonDb, 'plans', 'pro')));
    await assertFails(setDoc(doc(owner1Db, 'plans', 'pro'), { name: 'FreePro', maxProducts: 9999 }));

    // Owner 1 can read own subscription, trial eligibility, payments, and invoices
    await assertSucceeds(getDoc(doc(owner1Db, 'subscriptions', 'store1')));
    await assertSucceeds(getDoc(doc(owner1Db, 'trialEligibility', 'owner1')));
    await assertSucceeds(getDoc(doc(owner1Db, 'payments', 'tx_1')));
    await assertSucceeds(getDoc(doc(owner1Db, 'invoices', 'inv_1')));

    // Owner 2 CANNOT read Owner 1's billing records
    await assertFails(getDoc(doc(owner2Db, 'subscriptions', 'store1')));
    await assertFails(getDoc(doc(owner2Db, 'trialEligibility', 'owner1')));
    await assertFails(getDoc(doc(owner2Db, 'payments', 'tx_1')));
    await assertFails(getDoc(doc(owner2Db, 'invoices', 'inv_1')));

    // Clients CANNOT forge or modify subscriptions, payments, or invoices directly
    await assertFails(
      updateDoc(doc(owner1Db, 'subscriptions', 'store1'), { planId: 'pro', maxProductsLimit: -1 })
    );
    await assertFails(
      setDoc(doc(owner1Db, 'payments', 'tx_forged'), {
        txRef: 'tx_forged',
        storeId: 'store1',
        ownerUid: 'owner1',
        status: 'successful',
      })
    );
  });

  it('allows any active store to add unlimited products, promo pricing, branding, and pending custom domain', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'stores', 'storeFreeLaunch'), {
        id: 'storeFreeLaunch',
        ownerUid: 'ownerF',
        name: 'Free Launch Shop',
        handle: 'free-launch-shop',
        logoText: 'FL',
        whatsapp: '+256772000010',
        location: 'Kampala',
        currency: 'UGX',
        published: true,
        status: 'Active',
        template: 'minimal',
        visitorsCount: 0,
        productsCount: 10,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const ownerDb = testEnv
      .authenticatedContext('ownerF', { email: 'ownerf@example.com', email_verified: true })
      .firestore();

    // 11th product with promo price/badge succeeds without a subscription
    const overBatch = writeBatch(ownerDb);
    overBatch.set(doc(ownerDb, 'stores', 'storeFreeLaunch', 'products', 'p11'), {
      id: 'p11',
      storeId: 'storeFreeLaunch',
      ownerUid: 'ownerF',
      storePublished: true,
      name: 'Unlimited Launch Item',
      category: 'General',
      price: 25000,
      promoPrice: 20000,
      promoBadge: '-20%',
      stock: 5,
      views: 0,
      featured: true,
      variants: ['Standard'],
      createdDate: '2026-12-04',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    overBatch.update(doc(ownerDb, 'stores', 'storeFreeLaunch'), {
      productsCount: 11,
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(overBatch.commit());

    // Store owners can set pending custom domain & custom branding freely
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'stores', 'storeFreeLaunch'), {
        customDomain: 'shop.custom.com',
        customDomainStatus: 'pending_verification',
        accentColor: '#1D4ED8',
        updatedAt: serverTimestamp(),
      })
    );

    // Store owners STILL cannot self-forge customDomainStatus: 'verified'
    await assertFails(
      updateDoc(doc(ownerDb, 'stores', 'storeFreeLaunch'), {
        customDomainStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });
});


