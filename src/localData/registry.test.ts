import { getLocalDataResets, registerLocalDataReset } from './registry';

const entry = (id: string, title: string, order?: number) => ({
  id,
  title,
  description: `${title} data`,
  order,
  action: jest.fn(),
});

describe('local data registry', () => {
  it('sorts by order, then title, and unregisters', () => {
    const cleanups = [
      registerLocalDataReset(entry('c', 'Charlie')),
      registerLocalDataReset(entry('b', 'Bravo')),
      registerLocalDataReset(entry('a', 'Alpha', 5)),
    ];

    expect(getLocalDataResets().map(e => e.id)).toEqual(['a', 'b', 'c']);

    cleanups.forEach(cleanup => cleanup());
    expect(getLocalDataResets()).toEqual([]);
  });

  it('warns when an id is registered twice', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const first = registerLocalDataReset(entry('x', 'First'));
    const second = registerLocalDataReset(entry('x', 'Second'));

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"x"'));
    expect(getLocalDataResets().map(e => e.title)).toEqual(['Second']);

    // Unregistering the replaced entry must not remove the current one.
    first();
    expect(getLocalDataResets().map(e => e.title)).toEqual(['Second']);

    second();
    expect(getLocalDataResets()).toEqual([]);
    warn.mockRestore();
  });

  it('shares one registry between copies of the module', async () => {
    const cleanup = registerLocalDataReset(entry('shared', 'Shared'));

    await jest.isolateModulesAsync(async () => {
      const copy = await import('./registry');
      expect(copy.getLocalDataResets().map(e => e.id)).toEqual(['shared']);
    });

    cleanup();
  });
});
