# Changelog

All notable changes to this SDK. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/) (see STABILITY.md).

## [Unreleased]

### Added

- `bv-recommended` and `bv-rail` observe each item (half visible): `recommendation_shown` carries
  `viewedItemIds`, the ids in view when the list first appeared, and one more `recommendation_shown`
  with only `viewedItemIds` is sent when the page is hidden if more items came into view. Clicks
  carry `position` (0-based rank in the answer). The recommendation report gains `viewed` and
  `viewableCtr`.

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
