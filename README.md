# @bivrotha/widgets

Drop-in custom elements for personalisation: a rule-driven hero, a recommendations list, a content rail and a preference centre. Each is its own self-registering ESM bundle (6 KB gzip max), and `dist/index.js` has all four (12 KB) built with DOM APIs only (no `innerHTML`). If consent or the network fails, the server-rendered fallback inside the element stays.

## Install

Not on npm yet: vendor a built file from [the mirror](https://github.com/bivrotha-dev/bivrotha-widgets). Once published:

```bash
npm i @bivrotha/sdk @bivrotha/widgets
```

```js
import { init } from "@bivrotha/sdk";
import "@bivrotha/widgets"; // defines all four elements (or "@bivrotha/widgets/recommended", "/rail", "/hero", "/preference-centre")

window.bivrotha = init({ propertyKey: "bvp_...", consent: "MyCmp" });
```

Or from a CDN: `<script type="module" src="https://cdn.jsdelivr.net/npm/@bivrotha/widgets@0.5.0/dist/index.js"></script>`.

Widgets read the SDK from the element's `sdk` property, else `window.bivrotha`. `<bv-hero>`, `<bv-recommended>` and `<bv-rail>` need only `features`, `track` and `recommend` (`window.bivrotha = { features, track, recommend }`); `<bv-preference-centre>` needs the full instance.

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

### `<bv-recommended>` and `<bv-rail>`

```html
<bv-recommended slot-id="home" fields="title,url,image,price">
  <template data-card>
    <a href="{url}"><img src="{image}" alt="" /><span data-bv-field="title"></span>
      <b data-bv-field="price"></b><button data-bv-ignore>Save</button></a>
  </template>
  <p>Server-rendered fallback, kept without consent, on error or when the list is empty.</p>
</bv-recommended>
```

Attributes: `slot-id`, `catalog`, `strategy`, `item-id`, `owner` (stay inside one seller's items: adds `scope: { owner }`), `query` (what the visitor searched for: the catalog rows matching the text are recommended, see the Search section of docs/recommendations.md), `search-id` (your id of the search, sent on the shown and clicked events), `limit` (6, rail 8), `fields` (comma list of catalog fields to return), and `heading` on `<bv-rail>`. Changing one fetches again; `el.refresh()` does too.

- **Card.** A direct child `<template data-card>` is rendered once per item: `{field}` in attributes, `[data-bv-field="name"]` text, URLs checked (`http(s)` and relative only), `on*` attributes removed. Fields: `id`, `title`, `url`, `image`, `price`, `currency`, `brand`, `category`, `reason` (its text) and every catalog attribute as `attr_<name>`. Without a template the built-in card (`bv-list`, `bv-item`, `bv-link`, `bv-image`, `bv-title`) is used. The built-in image carries the item's `imageWidth` and `imageHeight` as `width` and `height` so the page does not jump while it loads; add the attribute `hover-image` to show the item's second image (`images[1]`) while the card is hovered or focused. A card template can use `{imageWidth}`, `{imageHeight}` and `{groupId}` too.
- **Style.** Light DOM, so your CSS applies. Custom properties: `--bv-gap` (12px), `--bv-card-width` (160px), `--bv-image-ratio` (1/1), `--bv-columns` (auto-fill).
- **Events** (bubbling, composed, on the element): `bv:rendered`, `bv:empty`, `bv:error`, `bv:shown`, `bv:click` (cancelable). `data-state` is `loading`, `ready`, `empty` or `error`.
- **Reporting.** `recommendation_shown` once per render when the first item is half visible, with `viewedItemIds` (the items in view by then; one more event with only `viewedItemIds` is sent when the page is hidden if more came into view); `recommendation_clicked` carries `position` (0-based rank); `recommendation_clicked` for a click on a card (the nearest `data-bv-item`), not for one inside a `data-bv-ignore` element. Both carry `recId`, `slot`, `strategy` and `variant`, so the strategy report needs no code.

Every attribute, event and the consent, error and empty behaviour are in the [widgets reference](https://bivrotha.com/docs/reference/widgets). Each SDK returns the whole recommend answer: see [what each SDK returns](https://bivrotha.com/docs/recommendations#what-each-sdk-returns).

### `<bv-preference-centre heading="What we know about you">`

The visitor's own view: what they told the site (remove each value), what was inferred (with "not
interested"), "clear everything", and "download a copy" (this site's profile and preferences as
JSON). Below that, a built-in access / delete / opt-out request: type and email, then the code we
email, posted to the hosted rights portal (`portal`, default `https://bivrotha.com`; the same flow
as `https://bivrotha.com/rights`). `delete-url="/privacy/requests"` replaces the form with a link
to your own page; `portal="off"` hides it. Needs the full SDK (`profile`, `preferences`).

Consent, language and sign-in (CS-50):

- `lang="fr"` picks the language (built in: en, es, fr, de, it, pt, nl, pl, sv, ja; default the page's
  `<html lang>`). The `strings` property rewords or translates any text
  (`el.strings = { fr: { title: "Vos données" } }`), `purposeLabels` names the purposes
  (`{ fr: { advertising: { name: "Publicité" } } }`).
- A consent section shows one switch per purpose. With `view-token="…"` (from
  `POST /api/v1/rights/view-token`, scoped to your org) the switches read and write the site's
  answers through the hosted portal. Without a token it shows what the SDK knows and a "Manage
  consent" button that fires the cancelable `bv-consent-open` event (and calls `el.onConsentOpen`)
  so your own consent tool opens. `consent="off"` leaves the section out.
### `<bv-aspect-form keys="a.b,c.d" locale="en">`

Asks the visitor for aspects. It reads the public question descriptors for `keys` (up to 50;
`GET /api/v1/aspects/questions`), draws one native, labelled control per aspect (checkbox, select,
checkboxes for several, number, date, text), prefills from the visitor's profile and, on submit,
calls `trait()` with only the values that changed, so they are stored as stated. The SDK sends
nothing without consent. An aspect that cannot be asked is skipped (console warning); one that needs
explicit consent is skipped unless `explicit-consent="<category>"` names it. `api` sets the app
origin, `heading` and `submit-label` the texts. Fires `bv-aspect-form:saved`. Parts: `form`,
`heading`, `field`, `label`, `hint`, `input`, `button`, `status`. Needs the full SDK (`profile`, `trait`).

## Documentation

- [Widgets reference](https://bivrotha.com/docs/reference/widgets)
- [Personalised home page](https://bivrotha.com/docs/recipes/personalised-home-page)
- [Recommendation carousel](https://bivrotha.com/docs/recipes/recommendation-carousel)
- [Known issues](https://bivrotha.com/docs/known-issues)
- Changelog: https://bivrotha.com/docs/changelog

## License

Apache-2.0.

This repository is a read-only mirror of the package in the Bivrotha monorepo. Open issues [here](https://github.com/bivrotha-dev/bivrotha-widgets/issues/new?template=sdk.yml); changes land upstream and sync automatically.
