# @bivrotha/widgets

Drop-in custom elements for personalisation: a rule-driven hero, a recommendations list and a content rail. Each is its own self-registering ESM bundle (6 KB gzip max) built with DOM APIs only (no `innerHTML`). If consent or the network fails, the server-rendered fallback inside the element stays.

## Install

Not published yet (`private` package). Build from `sdk/widgets` with `npm run build`; the bundles are `dist/personalised-hero.js`, `dist/recommended-items.js` and `dist/content-rail.js`.

Widgets read the SDK from the element's `sdk` property, else `window.bivrotha`:

```js
import { init, features, track } from "@bivrotha/sdk";
init({ propertyKey: "bvp_...", consent: "MyCmp" });
window.bivrotha = { features, track, recommend: myRecommend };
```

## Elements

### `<bv-hero rules="...">`

```html
<bv-hero rules="affinity:commerce.fashion > 0.6 => fashion; intent >= 3 => ready">
  <template data-block="default">...</template>
  <template data-block="fashion">...</template>
  <template data-block="ready">...</template>
  <h1>Welcome</h1><!-- fallback -->
</bv-hero>
```

Rules are `feature op number => block`, separated by `;` or new lines, operators `> >= < <= == !=`; first match wins, else `default`. A truthy `holdout` feature forces `default`. Emits `widget_view`.

### `<bv-recommended slot-id="home" catalog="shop" limit="6">` and `<bv-rail slot-id catalog limit heading>`

Call `sdk.recommend({ slot, catalog, limit })` and render items with `title`, `url` and `image` (only `http(s)` or same-origin URLs). Clicks emit `widget_click`. `bv-recommended` and `bv-rail` also report `recommendation_shown` (with `itemIds` and the `viewedItemIds` that were at least half visible) and `recommendation_clicked` (with `position`, the 0-based rank), which feed the recommendation report. Your `recommend` must return items with those fields: wrap the edge's `POST /v1/recommend` (which returns ids and scores) and join your product data ([recommendation recipe](https://bivrotha.com/docs/recipes/recommendation-carousel)).

### `<bv-preference-centre heading="What we know about you">`

The visitor's own view: what they told the site (remove each value), what was inferred (with "not
interested"), "clear everything", and "download a copy" (this site's profile and preferences as
JSON). Below that, a built-in access / delete / opt-out request: type and email, then the code we
email, posted to the hosted rights portal (`portal`, default `https://bivrotha.com`; the same flow
as `https://bivrotha.com/rights`). `delete-url="/privacy/requests"` replaces the form with a link
to your own page; `portal="off"` hides it. Needs the full SDK (`profile`, `preferences`).

## Documentation

- [Personalised home page](https://bivrotha.com/docs/recipes/personalised-home-page)
- [Recommendation carousel](https://bivrotha.com/docs/recipes/recommendation-carousel)
- [Known issues](https://bivrotha.com/docs/known-issues)
- Changelog: https://bivrotha.com/docs/changelog

## License

Apache-2.0.

This repository is a read-only mirror of the package in the Bivrotha monorepo. Open issues here; changes land upstream and sync automatically.
