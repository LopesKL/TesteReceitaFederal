import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { createFinanceSeed } from './seed';
import {
  clearLegacyFinanceState,
  clearPendingFinanceState,
  loadPendingFinanceStates,
  markLegacyFinanceMigrationReviewed,
  preserveLegacyFinanceState,
  readLegacyFinanceMigration,
  savePendingFinanceState,
} from './model';
import { getFirebaseServices } from './firebase';

const entityCollections = [
  'accounts',
  'categories',
  'incomes',
  'expenses',
  'cards',
  'invoices',
  'installments',
  'investments',
  'transfers',
  'investmentMovements',
];

const syncByUid = new Map();
let anonymousSignInPromise = null;
const MISSING_FIELD = Symbol('missing-field');

function getSyncManager(uid) {
  const manager = syncByUid.get(uid) || {
    confirmedState: null,
    snapshotState: null,
    snapshotRevision: 0,
    queue: Promise.resolve(),
    pendingWrites: 0,
  };
  syncByUid.set(uid, manager);
  return manager;
}

function stateDocument(db, uid) {
  return doc(db, 'users', uid, 'finance', 'state');
}

function recordDocument(db, uid, collectionName, recordId) {
  return doc(db, 'users', uid, collectionName, encodeURIComponent(String(recordId)));
}

function normalizeState(state = {}) {
  return {
    schemaVersion: 1,
    asOfDate: typeof state.asOfDate === 'string' ? state.asOfDate : createFinanceSeed().asOfDate,
    ...Object.fromEntries(entityCollections.map((key) => [key, Array.isArray(state[key]) ? state[key] : []])),
  };
}

function stripUndefined(value) {
  if (Array.isArray(value)) return value.map(stripUndefined).filter((field) => field !== undefined);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(([key, field]) => [key, stripUndefined(field)]),
  );
}

function stableStringify(value) {
  if (value === MISSING_FIELD) return '"__missing__"';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

function valuesEqual(first, second) {
  if (first === MISSING_FIELD || second === MISSING_FIELD) return first === second;
  return stableStringify(first) === stableStringify(second);
}

function isMergeableObject(value) {
  return value === MISSING_FIELD || (
    Boolean(value)
    && typeof value === 'object'
    && !Array.isArray(value)
    && !(value instanceof Date)
  );
}

function mergeNestedValue(base, target, remote) {
  if (valuesEqual(base, target)) return remote;
  if (!isMergeableObject(base) || !isMergeableObject(target) || !isMergeableObject(remote)) return target;

  const result = {};
  const keys = new Set([
    ...(base === MISSING_FIELD ? [] : Object.keys(base)),
    ...(target === MISSING_FIELD ? [] : Object.keys(target)),
    ...(remote === MISSING_FIELD ? [] : Object.keys(remote)),
  ]);

  keys.forEach((key) => {
    const baseValue = base === MISSING_FIELD || !Object.hasOwn(base, key) ? MISSING_FIELD : base[key];
    const targetValue = target === MISSING_FIELD || !Object.hasOwn(target, key) ? MISSING_FIELD : target[key];
    const remoteValue = remote === MISSING_FIELD || !Object.hasOwn(remote, key) ? MISSING_FIELD : remote[key];
    const mergedValue = mergeNestedValue(baseValue, targetValue, remoteValue);
    if (mergedValue !== MISSING_FIELD) result[key] = mergedValue;
  });

  return result;
}

function toStoredRecord(record, index, migrationId = null) {
  return {
    ...stripUndefined(record),
    id: String(record.id),
    _order: index,
    ...(migrationId ? { __migrationId: migrationId } : {}),
  };
}

function fromStoredRecord(record) {
  if (!record) return null;
  const clean = { ...record };
  delete clean._order;
  delete clean.__migrationId;
  return stripUndefined(clean);
}

function fromSnapshot(snapshot) {
  return snapshot.docs
    .map((item) => {
      const record = item.data();
      const order = record._order ?? 0;
      delete record._order;
      delete record.__migrationId;
      return { ...record, id: String(record.id || decodeURIComponent(item.id)), _order: order };
    })
    .sort((a, b) => a._order - b._order || a.id.localeCompare(b.id))
    .map((entry) => {
      const record = { ...entry };
      delete record._order;
      return record;
    });
}

function waitForInitialization(db, uid, expectedOwnerId) {
  return new Promise((resolve, reject) => {
    let unsubscribe = () => {};
    const timeout = setTimeout(() => finish(null, 'timeout'), 15_000);
    const finish = (error, result) => {
      clearTimeout(timeout);
      unsubscribe();
      if (error) reject(error);
      else resolve(result);
    };

    unsubscribe = onSnapshot(stateDocument(db, uid), (snapshot) => {
      if (!snapshot.exists()) finish(null, 'restart');
      else {
        const stateMeta = snapshot.data();
        if (stateMeta.initialized !== false) finish(null, 'initialized');
        else if (stateMeta.initializationId !== expectedOwnerId) finish(null, 'restart');
      }
    }, (error) => finish(error));
  });
}

async function ensureUserData(db, uid) {
  const migration = readLegacyFinanceMigration();
  const metaRef = stateDocument(db, uid);
  const ownerId = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  let waitAttempts = 0;
  let initializationSource = null;
  let initializedHere = false;

  while (!initializedHere) {
    const decision = await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(metaRef);
      if (existing.exists()) {
        const data = existing.data();
        if (data.initialized !== false) return { status: 'done' };

        const leaseStartedAt = data.initializationStartedAt?.toMillis?.() || 0;
        if (Date.now() - leaseStartedAt < 120_000) {
          return { status: 'wait', ownerId: data.initializationId };
        }

        transaction.update(metaRef, {
          initializationId: ownerId,
          initializationStartedAt: serverTimestamp(),
        });
        return { status: 'owner', source: data.migrationSource || 'seed' };
      }

      const source = migration.valid ? 'local' : 'seed';
      transaction.set(metaRef, {
        schemaVersion: 1,
        asOfDate: migration.state?.asOfDate || createFinanceSeed().asOfDate,
        initialized: false,
        migrationSource: source,
        initializationId: ownerId,
        initializationStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { status: 'owner', source };
    });

    if (decision.status === 'done') break;
    if (decision.status === 'wait') {
      const waitResult = await waitForInitialization(db, uid, decision.ownerId);
      if (waitResult === 'initialized') break;
      waitAttempts += 1;
      if (waitAttempts > 20) throw new Error('A inicialização do Firestore ainda não terminou. Tente novamente em instantes.');
      continue;
    }

    initializationSource = decision.source;
    if (initializationSource === 'local' && !migration.valid) {
      await runTransaction(db, async (transaction) => {
        const current = await transaction.get(metaRef);
        if (!current.exists() || current.data().initialized !== false || current.data().initializationId !== ownerId) return;
        transaction.update(metaRef, { initializationId: null, initializationStartedAt: null });
      });
      preserveLegacyFinanceState(uid);
      throw new Error('A migração anterior está incompleta e a cópia local válida não está disponível. A cópia antiga foi preservada.');
    }

    const initialState = normalizeState(
      initializationSource === 'local' ? migration.state : createFinanceSeed(),
    );
    const initialOperations = entityCollections.flatMap((collectionName) => (
      initialState[collectionName]
        .filter((record) => record?.id !== undefined && record?.id !== null)
        .map((record, index) => ({ collectionName, record, index }))
    ));

    // Remove partial records from a previous initialization lease before the
    // winning lease writes its complete generation.
    let leaseLost = false;
    for (const collectionName of entityCollections) {
      const existing = await getDocsFromServer(collection(db, 'users', uid, collectionName));
      for (let offset = 0; offset < existing.docs.length; offset += 450) {
        const refs = existing.docs.slice(offset, offset + 450).map((snapshot) => snapshot.ref);
        const renewed = await runTransaction(db, async (transaction) => {
          const current = await transaction.get(metaRef);
          if (!current.exists() || current.data().initialized !== false || current.data().initializationId !== ownerId) return false;
          const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
          snapshots.forEach((snapshot) => {
            if (!snapshot.exists() || snapshot.data().__migrationId === ownerId) return;
            transaction.delete(snapshot.ref);
          });
          transaction.update(metaRef, { initializationStartedAt: serverTimestamp() });
          return true;
        });
        if (!renewed) {
          leaseLost = true;
          break;
        }
      }
      if (!leaseLost && existing.docs.length === 0) {
        const renewed = await runTransaction(db, async (transaction) => {
          const current = await transaction.get(metaRef);
          if (!current.exists() || current.data().initializationId !== ownerId) return false;
          transaction.update(metaRef, { initializationStartedAt: serverTimestamp() });
          return true;
        });
        if (!renewed) leaseLost = true;
      }
      if (leaseLost) break;
    }
    if (leaseLost) continue;

    for (let offset = 0; offset < initialOperations.length; offset += 450) {
      const batch = writeBatch(db);
      initialOperations.slice(offset, offset + 450).forEach(({ collectionName, record, index }) => {
        batch.set(
          recordDocument(db, uid, collectionName, record.id),
          toStoredRecord(record, index, ownerId),
        );
      });
      await batch.commit();

      const renewed = await runTransaction(db, async (transaction) => {
        const current = await transaction.get(metaRef);
        if (!current.exists() || current.data().initializationId !== ownerId) return false;
        transaction.update(metaRef, { initializationStartedAt: serverTimestamp() });
        return true;
      });
      if (!renewed) {
        leaseLost = true;
        break;
      }
    }
    if (leaseLost) continue;

    const finished = await runTransaction(db, async (transaction) => {
      const current = await transaction.get(metaRef);
      if (!current.exists() || current.data().initializationId !== ownerId) return false;
      transaction.update(metaRef, {
        initialized: true,
        initializationStartedAt: null,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    if (!finished) continue;
    initializedHere = true;

    if (initializationSource === 'local') clearLegacyFinanceState();
    else if (migration.exists) preserveLegacyFinanceState(uid);
    else markLegacyFinanceMigrationReviewed();
  }

  if (!initializedHere && migration.exists) {
    preserveLegacyFinanceState(uid);
    return { legacyPreserved: true };
  }

  if (!migration.exists) markLegacyFinanceMigrationReviewed();
  return {
    legacyPreserved: initializedHere
      ? initializationSource !== 'local' && migration.exists
      : migration.exists,
  };
}

export function subscribeToFirebaseUser(onUser, onError) {
  const { auth } = getFirebaseServices();
  let active = true;
  const reportError = (error) => {
    if (active) onError(error);
  };

  const unsubscribe = onAuthStateChanged(auth, (user) => {
    if (user) {
      anonymousSignInPromise = null;
      if (active) onUser(user);
      return;
    }

    if (!anonymousSignInPromise) {
      anonymousSignInPromise = signInAnonymously(auth).catch((error) => {
        anonymousSignInPromise = null;
        throw error;
      });
    }
    anonymousSignInPromise.catch(reportError);
  }, reportError);

  return () => {
    active = false;
    unsubscribe();
  };
}

export function subscribeFinanceState(uid, onState, onError, onNotice = () => {}) {
  const { db } = getFirebaseServices();
  const manager = getSyncManager(uid);

  let cancelled = false;
  let failed = false;
  let unsubscribers = [];
  let metadata = null;
  let initialSnapshotsRemaining = entityCollections.length + 1;
  let initialStateEmitted = false;
  const pendingSnapshotCollections = new Set();
  const entities = Object.fromEntries(entityCollections.map((key) => [key, []]));

  const fail = (error) => {
    if (cancelled || failed) return;
    failed = true;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    onError(error);
  };

  const emitIfReady = () => {
    if (cancelled || failed || initialSnapshotsRemaining > 0) return;
    const nextState = normalizeState({ ...metadata, ...entities });
    manager.snapshotState = nextState;
    if (manager.pendingWrites === 0 && pendingSnapshotCollections.size === 0) {
      manager.confirmedState = nextState;
      if (!initialStateEmitted || loadPendingFinanceStates(uid).length === 0) {
        initialStateEmitted = true;
        onState(nextState);
      }
    }
  };

  const markInitialSnapshot = () => {
    if (initialSnapshotsRemaining > 0) initialSnapshotsRemaining -= 1;
    emitIfReady();
  };

  ensureUserData(db, uid).then((result) => {
    if (cancelled) return;
    if (result.legacyPreserved) {
      onNotice();
    }

    unsubscribers = entityCollections.map((collectionName) => onSnapshot(
      collection(db, 'users', uid, collectionName),
      { includeMetadataChanges: true },
      (snapshot) => {
        entities[collectionName] = fromSnapshot(snapshot);
        manager.snapshotRevision += 1;
        if (snapshot.metadata.hasPendingWrites) pendingSnapshotCollections.add(collectionName);
        else pendingSnapshotCollections.delete(collectionName);
        markInitialSnapshot();
      },
      fail,
    ));

    unsubscribers.push(onSnapshot(
      stateDocument(db, uid),
      { includeMetadataChanges: true },
      (snapshot) => {
        metadata = snapshot.exists() ? snapshot.data() : {};
        manager.snapshotRevision += 1;
        if (snapshot.metadata.hasPendingWrites) pendingSnapshotCollections.add('metadata');
        else pendingSnapshotCollections.delete('metadata');
        markInitialSnapshot();
      },
      fail,
    ));
  }).catch(fail);

  return () => {
    cancelled = true;
    unsubscribers.forEach((unsubscribe) => unsubscribe());
  };
}

function diffRecords(previous = [], next = []) {
  const previousById = new Map(previous.filter((record) => record?.id !== undefined).map((record) => [String(record.id), record]));
  const previousOrder = new Map(previous.filter((record) => record?.id !== undefined).map((record, index) => [String(record.id), index]));
  const nextById = new Map(next.filter((record) => record?.id !== undefined).map((record) => [String(record.id), record]));
  const changes = [];

  previousById.forEach((record, id) => {
    if (!nextById.has(id)) changes.push({ type: 'delete', id, base: record, index: previousOrder.get(id) });
  });

  next.forEach((record, index) => {
    if (record?.id === undefined || record?.id === null) return;
    const id = String(record.id);
    const before = stripUndefined(previousById.get(id));
    const after = stripUndefined(record);
    if (!before || stableStringify(before) !== stableStringify(after)) {
      changes.push({
        type: 'set',
        id,
        base: before || null,
        index,
        record: { ...toStoredRecord(after, index), _order: Date.now() * 1000 + index },
      });
    }
  });

  return changes;
}

export function mergeFinanceChanges(baseRawState, targetRawState, remoteRawState) {
  const base = normalizeState(baseRawState);
  const target = normalizeState(targetRawState);
  const remote = normalizeState(remoteRawState);
  const merged = { ...remote, schemaVersion: 1 };

  entityCollections.forEach((collectionName) => {
    const baseItems = base[collectionName];
    const targetItems = target[collectionName];
    const remoteItems = remote[collectionName];
    const baseById = new Map(baseItems.filter((item) => item?.id !== undefined).map((item) => [String(item.id), item]));
    const targetById = new Map(targetItems.filter((item) => item?.id !== undefined).map((item) => [String(item.id), item]));
    let result = [...remoteItems];

    // Apply a local delete only when the remote record still matches the base.
    // If another tab edited it, preserve that edit instead of losing the row.
    baseItems.forEach((item) => {
      if (item?.id === undefined || targetById.has(String(item.id))) return;
      const id = String(item.id);
      const remoteIndex = result.findIndex((candidate) => String(candidate?.id) === id);
      if (remoteIndex < 0) return;
      if (stableStringify(stripUndefined(result[remoteIndex])) === stableStringify(stripUndefined(item))) {
        result.splice(remoteIndex, 1);
      }
    });

    targetItems.forEach((item, index) => {
      if (item?.id === undefined || item?.id === null) return;
      const id = String(item.id);
      const before = baseById.get(id);
      const after = stripUndefined(item);
      const changed = !before || stableStringify(stripUndefined(before)) !== stableStringify(after);
      if (!changed) return;

      const currentIndex = result.findIndex((candidate) => String(candidate?.id) === id);
      if (currentIndex < 0) {
        // A locally edited record survives a concurrent remote delete. New IDs
        // are also inserted here; existing records keep the remote order.
        result.splice(Math.min(index, result.length), 0, after);
      } else {
        result[currentIndex] = mergeNestedValue(
          before || MISSING_FIELD,
          after,
          stripUndefined(result[currentIndex]),
        );
      }
    });

    merged[collectionName] = result;
  });

  merged.asOfDate = base.asOfDate === target.asOfDate
    ? remote.asOfDate
    : (remote.asOfDate === base.asOfDate || remote.asOfDate === target.asOfDate ? target.asOfDate : remote.asOfDate);
  return merged;
}

export function persistFinanceState(uid, rawState, rawBaseState) {
  const { db } = getFirebaseServices();
  const manager = syncByUid.get(uid);
  if (!manager) return Promise.reject(new Error('Aguarde o carregamento inicial dos dados do Firestore.'));

  const nextState = normalizeState(rawState);
  const latestObservedState = manager.snapshotState || manager.confirmedState || createFinanceSeed();
  const localBaseState = rawBaseState || latestObservedState;
  manager.pendingWrites += 1;
  let pendingRevisions = [];
  let currentWritePersisted = false;

  const write = manager.queue.catch(() => {}).then(async () => {
    const currentOutbox = await savePendingFinanceState(
      uid,
      localBaseState,
      nextState,
      (otherTabState) => mergeFinanceChanges(localBaseState, nextState, otherTabState),
    );
    currentWritePersisted = Boolean(currentOutbox);
    const pendingEntries = loadPendingFinanceStates(uid);
    pendingRevisions = pendingEntries.map((entry) => entry.revision);
    const previousState = manager.snapshotState || manager.confirmedState || createFinanceSeed();
    const durableBaseState = previousState;
    const queuedState = pendingEntries.reduce(
      (state, entry) => mergeFinanceChanges(entry.baseState, entry.nextState, state),
      previousState,
    );
    const durableNextState = mergeFinanceChanges(localBaseState, nextState, queuedState);
    const snapshotRevisionAtStart = manager.snapshotRevision;
    let mergedState = mergeFinanceChanges(durableBaseState, durableNextState, previousState);
    const changes = entityCollections.flatMap((collectionName) => (
      diffRecords(previousState[collectionName], mergedState[collectionName])
        .map((change) => ({ collectionName, ...change }))
    ));

    // Resolve each changed record against the current server version. This keeps
    // simultaneous edits to different fields from separate tabs/devices.
    for (let offset = 0; offset < changes.length; offset += 450) {
      const operations = changes.slice(offset, offset + 450);
      const resolved = await runTransaction(db, async (transaction) => {
        const refs = operations.map((operation) => recordDocument(db, uid, operation.collectionName, operation.id));
        const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
        const writes = [];

        operations.forEach((operation, index) => {
          const snapshot = snapshots[index];
          const ref = refs[index];
          if (operation.type === 'delete') {
            const remote = snapshot.exists() ? fromStoredRecord(snapshot.data()) : null;
            const base = fromStoredRecord(operation.base);
            // A delete wins if the remote record is unchanged; preserve a newer
            // remote edit so a stale tab cannot erase it.
            if (!remote || stableStringify(remote) === stableStringify(base)) {
              transaction.delete(ref);
              writes.push({ ...operation, resolvedRecord: null });
            } else {
              writes.push({ ...operation, type: 'set', resolvedRecord: remote });
            }
            return;
          }

          const remoteStored = snapshot.exists() ? snapshot.data() : null;
          const remote = fromStoredRecord(remoteStored);
          const base = fromStoredRecord(operation.base);
          let record;
          if (!snapshot.exists() || !base) {
            record = mergeNestedValue(MISSING_FIELD, fromStoredRecord(operation.record), remote || MISSING_FIELD);
          } else {
            record = mergeNestedValue(base, fromStoredRecord(operation.record), remote);
          }
          record = { ...record, id: String(operation.id) };
          const order = snapshot.exists()
            ? (remoteStored?._order ?? operation.record._order)
            : operation.record._order;
          transaction.set(ref, { ...record, _order: order });
          writes.push({ ...operation, resolvedRecord: record, resolvedOrder: order });
        });
        return writes;
      });

      resolved.forEach((operation) => {
        const list = mergedState[operation.collectionName];
        const currentIndex = list.findIndex((item) => String(item?.id) === String(operation.id));
        if (operation.type === 'delete') {
          if (currentIndex >= 0) list.splice(currentIndex, 1);
          return;
        }
        const record = fromStoredRecord(operation.resolvedRecord);
        if (currentIndex >= 0) list[currentIndex] = record;
        else list.splice(Math.min(operation.index, list.length), 0, record);
      });
    }

    await setDoc(stateDocument(db, uid), {
      schemaVersion: 1,
      asOfDate: mergedState.asOfDate,
      updatedAt: serverTimestamp(),
    }, { merge: true });

    const finalState = manager.snapshotRevision === snapshotRevisionAtStart || !manager.snapshotState
      ? mergedState
      : mergeFinanceChanges(previousState, mergedState, manager.snapshotState);
    manager.confirmedState = finalState;
    manager.snapshotState = finalState;
    await clearPendingFinanceState(uid, pendingRevisions);
    return finalState;
  }).catch((error) => {
    const syncError = new Error(error?.message || 'A sincronização com o Firestore falhou.');
    syncError.code = error?.code;
    syncError.pendingRecoveryUnavailable = !currentWritePersisted;
    syncError.cause = error;
    throw syncError;
  }).finally(() => {
    manager.pendingWrites = Math.max(0, manager.pendingWrites - 1);
  });

  manager.queue = write;
  return write;
}
