
import test from 'node:test';

import assert from 'node:assert/strict';

import {
  DEFAULT_CONTENT_FILTERS,
  filterContentPosts,
  localDateBoundary,
} from '../src/lib/content-filters.ts';

// ---------------------------------------------
// TEST DATA
// ---------------------------------------------

const post = (
  id,
  overrides = {},
) => ({
  id,
  title: `Post ${id}`,
  body: 'Content body',
  status: 'DRAFT',
  socialAccountId: null,
  createdAt: '2026-12-10T12:00:00Z',
  scheduledAt: null,
  ...overrides,
});

const records = [
  post('one', {
    title: 'Winter Launch',
    status: 'SCHEDULED',
    socialAccountId: 'yt1',
    scheduledAt: '2026-12-28T12:00:00Z',
  }),

  post('two', {
    title: 'Marketing Update',
    status: 'SIMULATED',
    socialAccountId: 'yt2',
    scheduledAt: '2026-12-29T12:00:00Z',
  }),

  post('three', {
    title: 'Draft note',
    status: 'DRAFT',
  }),
];

const apply = (
  changes = {},
) =>
  filterContentPosts(records, {
    ...DEFAULT_CONTENT_FILTERS,
    ...changes,
  });

// ---------------------------------------------
// TEST 1 — DEFAULT FILTERS
// ---------------------------------------------

test(
  'returns all records without filters',
  () => {
    assert.equal(
      apply().length,
      3,
    );
  },
);

// ---------------------------------------------
// TEST 2 — SEARCH
// ---------------------------------------------

test(
  'search is case insensitive and matches title or body',
  () => {
    assert.deepEqual(
      apply({
        search: 'WINTER',
      }).map((p) => p.id),
      ['one'],
    );

    assert.equal(
      apply({
        search: 'content BODY',
      }).length,
      3,
    );
  },
);

// ---------------------------------------------
// TEST 3 — STATUS
// ---------------------------------------------

test(
  'filters by current status',
  () => {
    assert.deepEqual(
      apply({
        status: 'SIMULATED',
      }).map((p) => p.id),
      ['two'],
    );
  },
);

// ---------------------------------------------
// TEST 4 — SOCIAL ACCOUNTS
// ---------------------------------------------

test(
  'filters by social account or unassigned posts',
  () => {
    assert.deepEqual(
      apply({
        accountId: 'yt1',
      }).map((p) => p.id),
      ['one'],
    );

    assert.deepEqual(
      apply({
        accountId: 'UNASSIGNED',
      }).map((p) => p.id),
      ['three'],
    );
  },
);

// ---------------------------------------------
// TEST 5 — INCLUSIVE DATE RANGE
// ---------------------------------------------

test(
  'filters inclusively by local calendar date',
  () => {
    const from = new Date(
      2026,
      11,
      28,
    );

    const to = new Date(
      2026,
      11,
      29,
    );

    const endExclusive = new Date(
      to.getFullYear(),
      to.getMonth(),
      to.getDate() + 1,
    );

    const expected = records
      .filter((p) => {
        const date = new Date(
          p.scheduledAt ??
          p.createdAt,
        );

        return (
          date >= from &&
          date < endExclusive
        );
      })
      .map((p) => p.id)
      .sort();

    assert.deepEqual(
      apply({
        from: '2026-12-28',
        to: '2026-12-29',
      })
        .map((p) => p.id)
        .sort(),
      expected,
    );
  },
);

// ---------------------------------------------
// TEST 6 — DRAFT DATE
// ---------------------------------------------

test(
  'uses creation date when a draft has no scheduled date',
  () => {
    assert.deepEqual(
      apply({
        from: '2026-12-10',
        to: '2026-12-10',
      }).map((p) => p.id),
      ['three'],
    );
  },
);

// ---------------------------------------------
// TEST 7 — SORTING
// ---------------------------------------------

test(
  'sorts oldest first when requested',
  () => {
    assert.deepEqual(
      apply({
        sort: 'OLDEST',
      }).map((p) => p.id),
      [
        'three',
        'one',
        'two',
      ],
    );
  },
);

// ---------------------------------------------
// TEST 8 — INVALID DATES
// ---------------------------------------------

test(
  'rejects impossible calendar dates',
  () => {
    assert.equal(
      localDateBoundary(
        '2026-02-30',
      ),
      null,
    );

    assert.equal(
      localDateBoundary(
        'not-a-date',
      ),
      null,
    );
  },
);

// ---------------------------------------------
// TEST 9 — IMMUTABILITY
// ---------------------------------------------

test(
  'does not mutate the input array',
  () => {
    const snapshot =
      records.map(
        (p) => p.id,
      );

    apply({
      sort: 'OLDEST',
    });

    assert.deepEqual(
      records.map(
        (p) => p.id,
      ),
      snapshot,
    );
  },
);
