import { useEffect, useState } from 'react';
import { makeStyles } from '@material-ui/core/styles';
import { identityApiRef, useApi } from '@backstage/core-plugin-api';
import { Progress, ResponseErrorPanel } from '@backstage/core-components';
import { catalogApiRef, EntityRefLink } from '@backstage/plugin-catalog-react';
import {
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Typography,
} from '@material-ui/core';
import {
  parseEntityRef,
  stringifyEntityRef,
  type Entity,
} from '@backstage/catalog-model';
import { readAll, type EntityVisitEntry } from './EntityVisitStorage';

type CommonProps = {
  limit?: number;
  allowedKinds?: string[];
};

type Row = {
  ref: string;
  kind: string;
  count: number;
  lastVisited: string;
};

type VisitOrder = (a: EntityVisitEntry, b: EntityVisitEntry) => number;

const useStyles = makeStyles(theme => ({
  list: { paddingTop: 0, paddingBottom: 0 },
  item: { paddingTop: 1, paddingBottom: 1 },
  secondaryAction: {
    right: theme.spacing(2),
    top: '50%',
    transform: 'translateY(-50%)',
  },
  empty: { padding: theme.spacing(2), color: theme.palette.text.secondary },
}));

const lower = (s: string) => s.toLocaleLowerCase('en-US');

const displayKind = (k?: string) => {
  const s = (k ?? '').trim();
  return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : 'Entity';
};

/** Most visits first; the most recent visit breaks ties. */
const byCount: VisitOrder = (a, b) =>
  b.count - a.count || b.lastVisited.localeCompare(a.lastVisited);

/** Most recent visit first. */
const byRecency: VisitOrder = (a, b) =>
  b.lastVisited.localeCompare(a.lastVisited);

/**
 * Pairs visits with the entities the catalog returned for them. The catalog
 * returns `undefined` for entities that were deleted or that the current user
 * may not read; those are skipped entirely, so not even the name from the
 * stored ref is shown.
 */
function buildRows(
  visits: EntityVisitEntry[],
  entities: (Entity | undefined)[],
): Row[] {
  const rows: Row[] = [];
  visits.forEach((v, i) => {
    const entity = entities[i];
    if (!entity) return;
    rows.push({
      ref: stringifyEntityRef(entity),
      kind: displayKind(entity.kind),
      count: v.count,
      lastVisited: v.lastVisited,
    });
  });
  return rows;
}

type VisitRowsState = { loading: boolean; rows: Row[]; error?: Error };

function useVisitRows(
  order: VisitOrder,
  limit: number,
  allowedKinds?: string[],
): VisitRowsState {
  const catalogApi = useApi(catalogApiRef);
  const identityApi = useApi(identityApiRef);
  const [state, setState] = useState<VisitRowsState>({
    loading: true,
    rows: [],
  });
  // A string key, so that inline arrays passed by consumers don't trigger a
  // refetch on every render.
  const kindsKey = allowedKinds?.map(lower).join('\n');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { userEntityRef } = await identityApi.getBackstageIdentity();
        const allowed = kindsKey === undefined ? undefined : kindsKey.split('\n');
        const max = Math.max(limit, 1);
        const candidates = readAll(userEntityRef)
          // Filter by kind before applying the limit.
          .filter(
            v => !allowed || allowed.includes(lower(parseEntityRef(v.ref).kind)),
          )
          .sort(order)
          // Fetch a few extra, so that deleted or hidden entities don't leave
          // the list short.
          .slice(0, max * 2);

        const entities =
          candidates.length > 0
            ? (
                await catalogApi.getEntitiesByRefs({
                  entityRefs: candidates.map(v => v.ref),
                })
              ).items
            : [];

        if (!cancelled) {
          setState({
            loading: false,
            rows: buildRows(candidates, entities).slice(0, max),
          });
        }
      } catch (e) {
        if (!cancelled) {
          setState({
            loading: false,
            rows: [],
            error: e instanceof Error ? e : new Error(String(e)),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogApi, identityApi, order, limit, kindsKey]);

  return state;
}

const EmptyState = ({ className }: { className: string }) => (
  <Typography variant="body2" className={className}>
    No entity visits recorded yet.
  </Typography>
);

/**
 * "Top Visited" — entities ordered by how often they have been opened, with the
 * most recent visit breaking ties.
 */
export const MostVisitedEntities = ({
  limit = 10,
  allowedKinds,
}: CommonProps) => {
  const classes = useStyles();
  const { loading, rows, error } = useVisitRows(byCount, limit, allowedKinds);

  if (loading) return <Progress />;
  if (error) return <ResponseErrorPanel error={error} />;
  if (rows.length === 0) return <EmptyState className={classes.empty} />;

  return (
    <List dense className={classes.list}>
      {rows.map(r => (
        <ListItem key={`${r.ref}-most`} dense classes={{ root: classes.item }}>
          <ListItemText
            primary={<EntityRefLink entityRef={r.ref} />}
            secondary={`${r.kind} • last: ${new Date(r.lastVisited).toLocaleString()}`}
            primaryTypographyProps={{ variant: 'body2' }}
            secondaryTypographyProps={{
              variant: 'caption',
              color: 'textSecondary',
            }}
          />
          <ListItemSecondaryAction className={classes.secondaryAction}>
            <Typography variant="caption" aria-label="Visits">
              {r.count}×
            </Typography>
          </ListItemSecondaryAction>
        </ListItem>
      ))}
    </List>
  );
};

/**
 * "Recently Visited" — the same entities ordered by most-recent visit time.
 */
export const RecentVisitedEntities = ({
  limit = 10,
  allowedKinds,
}: CommonProps) => {
  const classes = useStyles();
  const { loading, rows, error } = useVisitRows(byRecency, limit, allowedKinds);

  if (loading) return <Progress />;
  if (error) return <ResponseErrorPanel error={error} />;
  if (rows.length === 0) return <EmptyState className={classes.empty} />;

  return (
    <List dense className={classes.list}>
      {rows.map(r => (
        <ListItem
          key={`${r.ref}-recent`}
          dense
          classes={{ root: classes.item }}
        >
          <ListItemText
            primary={<EntityRefLink entityRef={r.ref} />}
            secondary={`${r.kind} • visits: ${r.count}`}
            primaryTypographyProps={{ variant: 'body2' }}
            secondaryTypographyProps={{
              variant: 'caption',
              color: 'textSecondary',
            }}
          />
          <ListItemSecondaryAction className={classes.secondaryAction}>
            <Typography variant="caption">
              {new Date(r.lastVisited).toLocaleString()}
            </Typography>
          </ListItemSecondaryAction>
        </ListItem>
      ))}
    </List>
  );
};
