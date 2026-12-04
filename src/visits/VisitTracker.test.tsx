import { act, render, waitFor } from '@testing-library/react';
import { identityApiRef } from '@backstage/core-plugin-api';
import { mockApis, TestApiProvider } from '@backstage/test-utils';
import { EntityProvider } from '@backstage/plugin-catalog-react';
import type { Entity } from '@backstage/catalog-model';
import { VisitTracker } from './VisitTracker';
import { readAll } from './EntityVisitStorage';

const alice = 'user:default/alice';

const makeEntity = (name: string): Entity => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind: 'Component',
  metadata: { name, namespace: 'default' },
  spec: {},
});

describe('VisitTracker', () => {
  beforeEach(() => window.localStorage.clear());

  // One instance for all renders, like the app-wide singleton.
  const identityApi = mockApis.identity({ userEntityRef: alice });

  const page = (entity: Entity) => (
    <TestApiProvider apis={[[identityApiRef, identityApi]]}>
      <EntityProvider entity={entity}>
        <VisitTracker />
      </EntityProvider>
    </TestApiProvider>
  );

  it('records a visit for the signed-in user', async () => {
    render(page(makeEntity('svc')));

    await waitFor(() =>
      expect(readAll(alice)).toEqual([
        expect.objectContaining({ ref: 'component:default/svc', count: 1 }),
      ]),
    );
  });

  it('does not count a refreshed entity object as a new visit', async () => {
    const { rerender } = render(page(makeEntity('svc')));
    await waitFor(() => expect(readAll(alice)).toHaveLength(1));

    // Same entity, new object instance, as after a catalog refresh.
    rerender(page(makeEntity('svc')));
    await act(async () => {});

    expect(readAll(alice)[0].count).toBe(1);
  });

  it('counts navigation to another entity', async () => {
    const { rerender } = render(page(makeEntity('a')));
    await waitFor(() => expect(readAll(alice)).toHaveLength(1));

    rerender(page(makeEntity('b')));

    await waitFor(() => expect(readAll(alice)).toHaveLength(2));
  });
});
