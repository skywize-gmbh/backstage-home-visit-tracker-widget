import { useEffect } from 'react';
import { identityApiRef, useApi } from '@backstage/core-plugin-api';
import { useEntity } from '@backstage/plugin-catalog-react';
import { stringifyEntityRef } from '@backstage/catalog-model';
import { recordVisit } from './EntityVisitStorage';

/**
 * Records a visit for the signed-in user whenever the surrounding entity
 * changes. Call this from any component that already lives inside an
 * `EntityLayout`/`EntityProvider`.
 */
export function useRecordEntityVisit(): void {
  const { entity } = useEntity();
  const identityApi = useApi(identityApiRef);
  // Depend on the ref string, not the object instance: a refreshed entity is
  // not a new visit.
  const ref = entity ? stringifyEntityRef(entity) : undefined;

  useEffect(() => {
    if (!ref) return undefined;
    let cancelled = false;
    identityApi
      .getBackstageIdentity()
      .then(({ userEntityRef }) => {
        if (!cancelled) recordVisit(userEntityRef, ref);
      })
      .catch(() => {
        // Tracking must never break the entity page.
      });
    return () => {
      cancelled = true;
    };
  }, [identityApi, ref]);
}

/**
 * Drop-in, render-nothing component that records a visit for the current
 * entity. Mount it once inside an entity page, e.g. at the top of
 * `entityPage` in `EntityPage.tsx`:
 *
 * ```tsx
 * const entityPage = (
 *   <>
 *     <VisitTracker />
 *     <EntitySwitch>{...}</EntitySwitch>
 *   </>
 * );
 * ```
 */
export const VisitTracker = (): JSX.Element | null => {
  useRecordEntityVisit();
  return null;
};
