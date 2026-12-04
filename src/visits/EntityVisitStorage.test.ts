import {
  clearAll,
  readAll,
  recordVisit,
  VISIT_RETENTION_MS,
} from './EntityVisitStorage';

const alice = 'user:default/alice';
const bob = 'user:default/bob';
const aliceKey = 'entity-visits:v2:user:default/alice';

describe('EntityVisitStorage', () => {
  beforeEach(() => window.localStorage.clear());

  it('records and counts visits case-insensitively', () => {
    recordVisit(alice, 'component:default/a');
    recordVisit(alice, 'Component:default/A');

    expect(readAll(alice)).toEqual([
      { ref: 'component:default/a', count: 2, lastVisited: expect.any(String) },
    ]);
  });

  it('keeps the history of different users apart', () => {
    recordVisit(alice, 'component:default/secret');

    expect(readAll(bob)).toEqual([]);
    expect(window.localStorage.getItem('entity-visits:v1')).toBeNull();
  });

  it('removes the legacy key that was shared by all users', async () => {
    window.localStorage.setItem(
      'entity-visits:v1',
      JSON.stringify([
        { ref: 'component:default/a', count: 1, lastVisited: '2026-07-03' },
      ]),
    );

    await jest.isolateModulesAsync(async () => {
      const storage = await import('./EntityVisitStorage');
      expect(storage.readAll(alice)).toEqual([]);
    });

    expect(window.localStorage.getItem('entity-visits:v1')).toBeNull();
  });

  it('ignores corrupted entries instead of throwing', () => {
    const now = new Date().toISOString();
    window.localStorage.setItem(
      aliceKey,
      JSON.stringify([
        null,
        'x',
        { ref: 1, count: 1, lastVisited: now },
        { ref: 'not-an-entity-ref', count: 1, lastVisited: now },
        { ref: 'component:default/a', count: '5', lastVisited: now },
        { ref: 'component:default/b', count: 1, lastVisited: 'yesterday' },
      ]),
    );

    expect(readAll(alice)).toEqual([]);
    expect(() => recordVisit(alice, 'component:default/c')).not.toThrow();
    expect(readAll(alice).map(e => e.ref)).toEqual(['component:default/c']);
  });

  it('treats unparsable or non-array data as empty', () => {
    window.localStorage.setItem(aliceKey, '{not json');
    expect(readAll(alice)).toEqual([]);

    window.localStorage.setItem(aliceKey, JSON.stringify({ ref: 'x' }));
    expect(readAll(alice)).toEqual([]);
  });

  it('drops visits older than the retention period', () => {
    const tooOld = new Date(Date.now() - VISIT_RETENTION_MS - 60_000);
    window.localStorage.setItem(
      aliceKey,
      JSON.stringify([
        {
          ref: 'component:default/old',
          count: 3,
          lastVisited: tooOld.toISOString(),
        },
        {
          ref: 'component:default/new',
          count: 1,
          lastVisited: new Date().toISOString(),
        },
      ]),
    );

    expect(readAll(alice).map(e => e.ref)).toEqual(['component:default/new']);
  });

  it('evicts the least recently visited entries on overflow', () => {
    const start = Date.now() - 1_000_000;
    const entries = Array.from({ length: 500 }, (_, i) => ({
      ref: `component:default/e${i}`,
      count: 1,
      lastVisited: new Date(start + i * 1000).toISOString(),
    }));
    // e0 was recorded first, but is the most visited and was opened last.
    entries[0] = {
      ref: 'component:default/e0',
      count: 100,
      lastVisited: new Date(start + 600_000).toISOString(),
    };
    window.localStorage.setItem(aliceKey, JSON.stringify(entries));

    recordVisit(alice, 'component:default/new');

    const refs = readAll(alice).map(e => e.ref);
    expect(refs).toHaveLength(500);
    expect(refs).toContain('component:default/e0');
    expect(refs).toContain('component:default/new');
    expect(refs).not.toContain('component:default/e1');
  });

  it('clearAll removes the visit data of every user and nothing else', () => {
    recordVisit(alice, 'component:default/a');
    recordVisit(bob, 'component:default/b');
    window.localStorage.setItem('some-other-plugin', 'keep');

    clearAll();

    expect(readAll(alice)).toEqual([]);
    expect(readAll(bob)).toEqual([]);
    expect(window.localStorage.getItem('some-other-plugin')).toBe('keep');
  });
});
