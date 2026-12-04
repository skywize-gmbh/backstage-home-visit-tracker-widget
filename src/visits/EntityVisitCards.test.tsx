import type { ReactElement } from 'react';
import { screen } from '@testing-library/react';
import { identityApiRef } from '@backstage/core-plugin-api';
import {
  mockApis,
  renderInTestApp,
  TestApiProvider,
} from '@backstage/test-utils';
import {
  catalogApiRef,
  entityRouteRef,
  type CatalogApi,
} from '@backstage/plugin-catalog-react';
import { stringifyEntityRef, type Entity } from '@backstage/catalog-model';
import { MostVisitedEntities, RecentVisitedEntities } from './EntityVisitCards';
import { recordVisit } from './EntityVisitStorage';

const alice = 'user:default/alice';

const entity = (kind: string, name: string): Entity => ({
  apiVersion: 'backstage.io/v1alpha1',
  kind,
  metadata: { name, namespace: 'default' },
  spec: {},
});

/** A catalog that knows only `entities`, like one filtered by permissions. */
const catalogWith = (entities: Entity[]): Partial<CatalogApi> => ({
  getEntitiesByRefs: jest.fn(async ({ entityRefs }) => ({
    items: entityRefs.map(ref =>
      entities.find(e => stringifyEntityRef(e) === ref),
    ),
  })),
});

const renderWidget = (ui: ReactElement, catalogApi: Partial<CatalogApi>) =>
  renderInTestApp(
    <TestApiProvider
      apis={[
        [catalogApiRef, catalogApi],
        [identityApiRef, mockApis.identity({ userEntityRef: alice })],
      ]}
    >
      {ui}
    </TestApiProvider>,
    { mountedRoutes: { '/catalog/:namespace/:kind/:name': entityRouteRef } },
  );

describe('visited entity widgets', () => {
  beforeEach(() => window.localStorage.clear());

  it('does not show entities the catalog does not return for this user', async () => {
    recordVisit(alice, 'component:default/visible-service');
    recordVisit(alice, 'component:default/secret-service');

    await renderWidget(
      <MostVisitedEntities />,
      catalogWith([entity('Component', 'visible-service')]),
    );

    expect(await screen.findByText('visible-service')).toBeInTheDocument();
    expect(screen.queryByText(/secret-service/)).not.toBeInTheDocument();
  });

  it('only shows the history of the signed-in user', async () => {
    recordVisit('user:default/bob', 'component:default/bobs-service');

    await renderWidget(
      <RecentVisitedEntities />,
      catalogWith([entity('Component', 'bobs-service')]),
    );

    expect(
      await screen.findByText('No entity visits recorded yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('bobs-service')).not.toBeInTheDocument();
  });

  it('applies the kind filter before the limit', async () => {
    for (let i = 0; i < 3; i++) {
      recordVisit(alice, 'user:default/bob');
      recordVisit(alice, 'group:default/team');
    }
    recordVisit(alice, 'component:default/one');
    recordVisit(alice, 'component:default/two');

    await renderWidget(
      <MostVisitedEntities limit={2} allowedKinds={['Component']} />,
      catalogWith([
        entity('User', 'bob'),
        entity('Group', 'team'),
        entity('Component', 'one'),
        entity('Component', 'two'),
      ]),
    );

    expect(await screen.findByText('one')).toBeInTheDocument();
    expect(screen.getByText('two')).toBeInTheDocument();
    expect(screen.queryByText('bob')).not.toBeInTheDocument();
  });

  it('shows catalog errors instead of the empty state', async () => {
    recordVisit(alice, 'component:default/a');

    await renderWidget(<RecentVisitedEntities />, {
      getEntitiesByRefs: jest.fn().mockRejectedValue(new Error('catalog down')),
    });

    expect((await screen.findAllByText(/catalog down/)).length).toBeGreaterThan(0);
    expect(
      screen.queryByText('No entity visits recorded yet.'),
    ).not.toBeInTheDocument();
  });
});
