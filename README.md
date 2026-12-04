# @skywize-gmbh/backstage-home-visit-tracker-widget

A small, self-contained [Backstage](https://backstage.io) frontend plugin that
tracks the catalog entities a user opens and surfaces them again:

- **Top Visited** — a homepage widget listing entities by how often they are opened.
- **Recently Visited** — a homepage widget listing entities by most recent visit.
- **Local data** — a user-settings tab for clearing the browser-local data the
  plugin stores. The tab is an **extensible surface**: every plugin that keeps
  per-browser data contributes one row to it (this plugin contributes the
  "Visited entities" row).

Everything is stored in the browser (`localStorage`), separately for each
signed-in user — **no backend, database, or API is required.**

| Recently Visited | Top Visited |
| --- | --- |
| ![Recently Visited widget](https://raw.githubusercontent.com/skywize-gmbh/backstage-home-visit-tracker-widget/main/docs/images/recently-visited.png) | ![Top Visited widget](https://raw.githubusercontent.com/skywize-gmbh/backstage-home-visit-tracker-widget/main/docs/images/top-visited.png) |

The plugin ships for **both** frontend systems:

| Frontend system | Import from |
| --- | --- |
| Classic (legacy) | `@skywize-gmbh/backstage-home-visit-tracker-widget` |
| New Frontend System | `@skywize-gmbh/backstage-home-visit-tracker-widget/alpha` |

Verified against Backstage `1.57.x` (`@backstage/frontend-plugin-api` `^1.0`,
`@backstage/plugin-catalog-react` `^4.0`, `@backstage/plugin-home-react`
`^0.1.44`). Requires React 18. For older Backstage releases, use `0.1.x`.

---

## Prerequisites

This plugin adds widgets/cards to your app's **home page** — it does not create
one. A clean `@backstage/create-app` scaffold has no home page by default, so
you need [`@backstage/plugin-home`](https://backstage.io/docs/getting-started/homepage)
installed and set up first:

```bash
yarn --cwd packages/app add @backstage/plugin-home
```

- **Classic (legacy) frontend system**: install `@backstage/plugin-home` and
  mount a `<HomePageGrid>` (inside a `<HomePage>`) on your home route — that's
  what `<MostVisitedCard />` / `<RecentlyVisitedCard />` render into.
- **New Frontend System**: add `@backstage/plugin-home/alpha` to your `features`
  in `createApp` — that's what provides the home page and the widget catalog
  this plugin's widgets register themselves into.

Without one of the above, installing this plugin alone won't show anything.

---

## Installation

From your Backstage repo root:

```bash
yarn --cwd packages/app add @skywize-gmbh/backstage-home-visit-tracker-widget
```

Or, with npm:

```bash
npm install @skywize-gmbh/backstage-home-visit-tracker-widget -w packages/app
```

---

## New Frontend System (recommended)

### 1. Install the plugin

```ts
// packages/app/src/App.tsx
import { createApp } from '@backstage/frontend-defaults';
import visitedPlugin from '@skywize-gmbh/backstage-home-visit-tracker-widget/alpha';

export const app = createApp({
  features: [
    visitedPlugin,
    // ...your other features
  ],
});
```

This registers, out of the box:

- two home-page widgets (**Top Visited**, **Recently Visited**) available in the
  home page widget catalog, and
- a **Local data** tab under **Settings**, pre-populated with the
  "Visited entities" row.

### 2. Record visits

Mount the tracker on your entity page so visits are recorded as users browse.
In the New Frontend System this is typically done with an entity-page card or
content extension that renders `<VisitTracker />` (it renders nothing):

```tsx
import { VisitTracker } from '@skywize-gmbh/backstage-home-visit-tracker-widget';
```

If you keep a custom `EntityPage`, simply render `<VisitTracker />` once inside
it (see the legacy example below).

---

## Classic (legacy) frontend system

### 1. Homepage widgets

Add the cards to your custom home page:

```tsx
// packages/app/src/components/home/HomePage.tsx
import { MostVisitedCard, RecentlyVisitedCard } from '@skywize-gmbh/backstage-home-visit-tracker-widget';

// inside your <HomePageGrid> / layout:
<MostVisitedCard />
<RecentlyVisitedCard />
```

### 2. Local data settings tab

```tsx
// packages/app/src/App.tsx
import { SettingsLayout } from '@backstage/plugin-user-settings';
import { LocalDataSettingsContent } from '@skywize-gmbh/backstage-home-visit-tracker-widget';

const settingsPage = (
  <SettingsLayout>
    {/* ...existing routes... */}
    <SettingsLayout.Route path="local-data" title="Local data">
      <LocalDataSettingsContent />
    </SettingsLayout.Route>
  </SettingsLayout>
);
```

### 3. Record visits

Drop the tracker into your entity page:

```tsx
// packages/app/src/components/catalog/EntityPage.tsx
import { VisitTracker } from '@skywize-gmbh/backstage-home-visit-tracker-widget';

const entityPage = (
  <>
    <VisitTracker />
    <EntitySwitch>{/* ... */}</EntitySwitch>
  </>
);
```

---

## The "Local data" tab is shared and extensible

The tab does not hard-code its rows. Each row is a `LocalDataResetEntry`
registered through a small, framework-agnostic API. This plugin registers its
own row on import:

```ts
import { registerLocalDataReset } from '@skywize-gmbh/backstage-home-visit-tracker-widget';

registerLocalDataReset({
  id: 'visited-entities',
  title: 'Visited entities',
  description: 'The data behind the “Top Visited” and “Recently Visited” widgets.',
  action: () => clearEntityVisits(),
});
```

The `LocalDataSettingsContent` component renders every registered row plus a
"Reset all local data" action, and reacts live as rows register.

> The registry lives in this package for now. It is a page-wide singleton, so
> the tab stays complete even if two versions of this package end up in the
> bundle. As the number of contributing plugins grows it can be lifted into a
> shared `*-local-data-common` package without any change to the contribution
> API.
>
> Registering an `id` that is already taken replaces the existing row and logs
> a warning.

### `LocalDataResetEntry`

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Stable unique id (also the React key / de-dupe key). |
| `title` | `string` | Row heading, e.g. `"Visited entities"`. |
| `description` | `string` | One-line explanation of what gets cleared. |
| `action` | `() => void \| Promise<void>` | Runs on click. |
| `successMessage` | `string?` | Toast text. Defaults to `` `${title} cleared.` ``. |
| `buttonLabel` | `string?` | Defaults to `"Clear"`. |
| `order` | `number?` | Ascending sort hint. |

---

## Public API

| Export | Available from | Purpose |
| --- | --- | --- |
| `default` (frontend plugin) | `/alpha` | NFS plugin with both widgets + settings tab. |
| `visitedPlugin` | root | Legacy plugin instance. |
| `MostVisitedCard`, `RecentlyVisitedCard` | root | Legacy homepage cards. |
| `LocalDataSettingsContent` | root | The Local data tab UI. |
| `VisitTracker`, `useRecordEntityVisit` | root | Record visits from an entity page. |
| `MostVisitedEntities`, `RecentVisitedEntities` | root | Raw list components. |
| `recordVisit(userEntityRef, ref)`, `readEntityVisits(userEntityRef)`, `clearEntityVisits()` | root | Storage primitives. `clearEntityVisits` clears the history of every user of this browser. |
| `registerLocalDataReset`, `useLocalDataResets`, `getLocalDataResets` | root & `/alpha` | Local data contribution API. |
| `DEFAULT_KINDS`, `DEFAULT_LIMIT` | root | Widget defaults. |

---

## Data & privacy

Visits are kept in the visitor's browser, under one `localStorage` key per
signed-in user (`entity-visits:v2:<userEntityRef>`). Nothing is sent to a
server.

- **Per user:** each signed-in user only sees their own history, also on a
  shared browser.
- **Only what the user may read:** the widgets show an entity only if the
  catalog returns it for the current user. Deleted entities and entities the
  user has no read access to are hidden.
- **Retention:** visits older than 90 days are dropped, and at most 500
  entities are kept per user.
- **Clearing:** the **Local data** settings tab clears the visit history of
  every user of this browser.

---

## Upgrading from 0.1.x

- Requires Backstage `1.57` or newer and React 18.
- Visit history is now stored per user. The old shared `entity-visits:v1` key
  cannot be attributed to a user and is deleted on first load, so existing
  history starts over once.
- `recordVisit` and `readEntityVisits` take the user entity ref as their first
  argument. `<VisitTracker />` and `useRecordEntityVisit()` resolve it
  automatically.
- "Reset all local data" asks for confirmation and reports rows that could not
  be cleared.

See [CHANGELOG.md](./CHANGELOG.md) for details.

---

## Development

Requires Node.js 22.13 or newer (see `.nvmrc`).

```bash
yarn install
yarn tsc      # type-check and emit declarations (needed before build)
yarn lint
yarn test
yarn build    # produces dist/ (root + alpha entry points)
```

## Security

See [SECURITY.md](./SECURITY.md) for how to report a vulnerability.

## License

Apache-2.0
