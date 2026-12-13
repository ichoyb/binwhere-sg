import assert from 'node:assert/strict';

import {
  MAX_PENDING_QUERY_LENGTH,
  PENDING_QUERY_KEY,
  PENDING_QUERY_TTL_MS,
  consumePendingQuery,
  setPendingQuery,
} from './pending-query';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function withMockStorage(storage: StorageLike, fn: () => void) {
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { sessionStorage: storage };
  try {
    fn();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
}

runTest('helpers no-op cleanly when window is absent', () => {
  assert.equal(setPendingQuery('Plastic bottle', 1_000), false);
  assert.equal(consumePendingQuery(1_000), null);
});

runTest('setPendingQuery and consumePendingQuery round-trip once and clear storage', () => {
  const storage = createMemoryStorage();
  withMockStorage(storage, () => {
    assert.equal(setPendingQuery('  Bubble tea cup  ', 1_000), true);
    assert.equal(consumePendingQuery(1_500), 'Bubble tea cup');
    assert.equal(consumePendingQuery(1_600), null);
    assert.equal(storage.getItem(PENDING_QUERY_KEY), null);
  });
});

runTest('consumePendingQuery accepts the exact TTL boundary', () => {
  const storage = createMemoryStorage();
  withMockStorage(storage, () => {
    setPendingQuery('Milo packet', 1_000);
    assert.equal(consumePendingQuery(1_000 + PENDING_QUERY_TTL_MS), 'Milo packet');
    assert.equal(storage.getItem(PENDING_QUERY_KEY), null);
  });
});

runTest('setPendingQuery rejects whitespace without touching storage and truncates without splitting emoji', () => {
  const storage = createMemoryStorage();
  withMockStorage(storage, () => {
    assert.equal(setPendingQuery('   ', 1_000), false);
    assert.equal(storage.getItem(PENDING_QUERY_KEY), null);

    const withEmoji = `${'a'.repeat(MAX_PENDING_QUERY_LENGTH - 1)}🧴`;
    assert.equal(setPendingQuery(withEmoji, 1_000), true);
    const consumed = consumePendingQuery(1_000);
    assert.ok(consumed !== null);
    assert.equal(consumed.length, MAX_PENDING_QUERY_LENGTH - 1);
    assert.equal(consumed.isWellFormed(), true);

    // Oversized payloads already in storage are also truncated safely on read.
    storage.setItem(PENDING_QUERY_KEY, JSON.stringify({ text: withEmoji, createdAt: 1_000 }));
    const consumedFromRaw = consumePendingQuery(1_000);
    assert.ok(consumedFromRaw !== null);
    assert.equal(consumedFromRaw.length, MAX_PENDING_QUERY_LENGTH - 1);
    assert.equal(consumedFromRaw.isWellFormed(), true);
  });
});

runTest('consumePendingQuery drops and removes expired, future-dated or malformed payloads', () => {
  const storage = createMemoryStorage();
  withMockStorage(storage, () => {
    setPendingQuery('Power bank', 1_000);
    assert.equal(consumePendingQuery(1_000 + PENDING_QUERY_TTL_MS + 1), null);
    assert.equal(storage.getItem(PENDING_QUERY_KEY), null);

    setPendingQuery('Power bank', 5_000);
    assert.equal(consumePendingQuery(4_999), null);
    assert.equal(storage.getItem(PENDING_QUERY_KEY), null);

    for (const raw of ['{bad json', 'null', '{"text":1,"createdAt":5000}', '{"text":"x","createdAt":1e400}']) {
      storage.setItem(PENDING_QUERY_KEY, raw);
      assert.equal(consumePendingQuery(5_000), null);
      assert.equal(storage.getItem(PENDING_QUERY_KEY), null);
    }
  });
});

runTest('helpers degrade gracefully when sessionStorage throws, including removeItem failure', () => {
  const broken: StorageLike = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('denied'); },
    removeItem: () => { throw new Error('denied'); },
  };
  withMockStorage(broken, () => {
    assert.equal(setPendingQuery('Plastic bottle', 1_000), false);
    assert.equal(consumePendingQuery(1_000), null);
  });

  // If removeItem fails after getItem succeeds, consumePendingQuery must return null
  // so callers never loop on an unremovable entry.
  const stored = JSON.stringify({ text: 'Plastic bottle', createdAt: 1_000 });
  const unremovable: StorageLike = {
    getItem: () => stored,
    setItem: () => undefined,
    removeItem: () => { throw new Error('quota/locked'); },
  };
  withMockStorage(unremovable, () => {
    assert.equal(consumePendingQuery(1_500), null);
  });
});
