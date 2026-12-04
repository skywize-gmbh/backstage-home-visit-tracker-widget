# Changelog

## 0.2.0

### Breaking changes

- Requires Backstage 1.57 or newer (`@backstage/frontend-plugin-api` `^1.0`,
  `@backstage/plugin-catalog-react` `^4.0`) and React 18.
- Visit history is stored per signed-in user under
  `entity-visits:v2:<userEntityRef>`. The previous shared key
  `entity-visits:v1` is deleted on first load, so existing history starts over
  once.
- `recordVisit(userEntityRef, ref)` and `readEntityVisits(userEntityRef)` take
  the user entity ref as their first argument. `<VisitTracker />` and
  `useRecordEntityVisit()` resolve it automatically.

### Security

- Visit history is no longer shared between users of the same browser.
- The widgets only show entities that the catalog returns for the current
  user. Deleted entities and entities the user may not read are hidden instead
  of being shown by name.
- Data read from `localStorage` is validated. Malformed entries are ignored
  instead of crashing the entity page or the widgets.
- Visits older than 90 days are dropped.
- "Reset all local data" asks for confirmation, runs every reset action even if
  one fails, and reports the rows that could not be cleared.
- The local data registry is a page-wide singleton and warns when an entry is
  replaced.
- Dependencies updated. The lockfile no longer contains critical advisories.

### Fixes

- On overflow, the least recently visited entries are evicted instead of the
  ones recorded first.
- The widgets apply the kind filter before the limit.
- Refreshing an entity no longer counts as another visit.
- Catalog errors are shown in the widgets instead of "No entity visits
  recorded yet.", and a loading indicator is shown while visits load.

### Internal

- Switched to the automatic JSX runtime (`"jsx": "react-jsx"`).
- Added tests, an ESLint config, a CI workflow and Dependabot configuration.
