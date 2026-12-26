# Changelog

All notable changes to this SDK. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/) (see STABILITY.md).

## [Unreleased]

### Removed

- `<bv-preference-centre>` no longer has its own access / deletion / opt-out request form (and `rightsForm` is gone): file requests on your own privacy page, which your server sends to `POST /api/v1/rights/intake`, and link it with `delete-url`.

## [0.5.0] - 2026-12-22

The deprecation-notice period and the release-candidate week were waived for this pre-1.0 release; see Migration.

### Added

- `bv-recommended` reads `display-currency="EUR"` (sends `filters.displayCurrency`: each card's `displayPrice` is in that currency, indicative), `min-drop-percent="10"` and `within-days="60"` (the `price_dropped` filters). `show-drop` on `bv-recommended` or `bv-rail` puts a `-30%` badge (`bv-drop`, `data-bv-drop`) on a card whose item has a `dropPercent`; the built-in card shows `displayPrice` when the answer has one (RC-31, RC-32).
- `bv-recommended` reads `paging` (loads the next page when the end of the list scrolls into view, one `recommendation_shown` per page) and `mix="for_you:0.6,newest:0.4"` (2 to 5 weighted strategies in one list; `recommendation_shown` is sent once per component, with that component's `itemIds` and strategy) (RC-50, RC-58).

- `<bv-recommended-group dedupe>`: the `bv-recommended` and `bv-rail` elements inside it are answered by one `recommendBatch` call (one lookup for the group); with `dedupe` an item shows in the first rail that picks it. An SDK without `recommendBatch` is asked rail by rail. A rail that fails alone keeps its server-rendered content.
- `bv-recommended` reads `min-items="3"`, `fallbacks="popular,newest"` (`fallbacks=""` means none) and `top-up`: fewer items than `min-items` renders nothing and sends no `recommendation_shown`.
- The widgets send `surface: "embed"` (or their `surface` attribute) with the recommend request and on `recommendation_shown` and `recommendation_clicked` (MK-86).
- `<bv-aspect-form keys="...">` (PF-57): asks for aspects. It reads the public question descriptors (`GET /api/v1/aspects/questions`), draws one native control per aspect (checkbox, select, checkboxes for several, number, date, text), prefills from the visitor's profile and, on submit, calls `trait()` with only the changed values, which stores them as stated. Aspects that need explicit consent are left out unless `explicit-consent="<category>"` names it; aspects that cannot be asked are skipped. Fires `bv-aspect-form:saved`.
- `bv-recommended` and `bv-rail` call `sdk.recommend` with `client: "widgets"`, so the SDK sends `X-Bivrotha-Client: widgets/<version>` and the edge counts the calls for the usage numbers in `GET /api/v1/billing` (`recommend.widget`). With no personalization consent the SDK makes the call a cacheable `GET`.
- `<bv-preference-centre>`: `lang` and the `strings` and `purposeLabels` properties (ten built-in
  languages, `lang` and `dir` set on the root), a consent section with the cancelable
  `bv-consent-open` event and the `onConsentOpen` property (`consent="off"` hides it), and
  `view-token`, a token from `POST /rights/view-token` that makes the section read and write the
  site's answers on the hosted portal.
- `bv-recommended` and `bv-rail` observe each item (half visible): `recommendation_shown` carries
  `viewedItemIds`, the ids in view when the list first appeared, and one more `recommendation_shown`
  with only `viewedItemIds` is sent when the page is hidden if more items came into view. Clicks
  carry `position` (0-based rank in the answer). The recommendation report gains `viewed` and
  `viewableCtr`.
- `<template data-card>`: the card is the site's own markup, rendered once per item with `{field}`
  attributes and `[data-bv-field]` text (URL attributes scheme-checked, `on*` removed). Fields: `id`,
  `title`, `url`, `image`, `price`, `currency`, `brand`, `category`, `reason` (its text) and every catalog
  attribute as `attr_<name>`.
- `fields` attribute on `bv-recommended` and `bv-rail`: the catalog fields to return.
- DOM events `bv:rendered`, `bv:empty`, `bv:error`, `bv:shown` and `bv:click` (cancelable), and `data-state`
  (`loading`, `ready`, `empty`, `error`).
- `data-bv-item` on each card root and `data-bv-ignore`: a click on the card reports
  `recommendation_clicked`, a click on an element marked `data-bv-ignore` does not.
- Built-in card class names `bv-list`, `bv-item`, `bv-link`, `bv-image`, `bv-title` and CSS custom
  properties `--bv-gap`, `--bv-card-width`, `--bv-image-ratio`, `--bv-columns`.
- `observedAttributes` (`slot-id`, `catalog`, `strategy`, `item-id`, `limit`, `fields`, and `heading` on the
  rail): a changed attribute fetches and renders again. `refresh()` does it on demand.
- `dist/index.js`: every element in one bundle (12 KB gzip budget), and the package `exports`
  `.`, `./recommended`, `./rail`, `./hero` and `./preference-centre`.

First npm release (the package is no longer private).

### Changed

- Clicks are detected on the nearest `data-bv-item` ancestor instead of the built-in link, so a
  template's own link is reported. The built-in markup (`ul > li > a`) is unchanged.
- An empty answer or an error puts the server-rendered children back after an earlier render.
- `recommendation_shown` carries `recId`, `slot`, `strategy` and `variant` from the response when the
  SDK returns them on the items array.

### Removed

- `private: true`: the package is published to npm.

### Migration

- If your code listens for clicks on the built-in link of a custom card template, mark the clickable ancestor with `data-bv-item`; the built-in markup needs no change.

## [0.4.0] - 2026-12-18

### Changed

- Version aligned to 0.4.0 with every other Bivrotha SDK.

## [0.3.0] - 2026-12-18

### Changed

- `bv-preference-centre` posts rights requests to the deployment's rights portal (remote config
  `rightsPortal`, via the SDK's `config()`) unless the `portal` attribute is set.
- `bv-preference-centre` links to the portal's hosted preference centre (`<portal>/preferences`),
  which shows and edits what every network site holds, not just this site.

## [0.1.0] - 2026-12-17

### Added

- `bv-hero`, `bv-recommended`, `bv-rail` and `bv-preference-centre` custom elements; each a self-registering ESM bundle (6 KB gzip max).
