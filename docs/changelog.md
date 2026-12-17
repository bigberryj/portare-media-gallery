# Changelog

## 1.0.1 — 2026-12-17

- Reserve stacked Blocksy phone header rows (logo row + menu row) when measuring the overlay header; previous max-row measurement under-reserved by the menu row height on phones.
- Add automatic top clearance when a shortcode-hosted gallery would otherwise sit at the top of a plain page under an overlay header; pages whose content already clears the header are untouched, and clearance is removed if the page layout changes.
- Browser tests: overlay-header clearance round-trip added to the Chromium harness.

## 1.0.0 — 2026-12-17

Initial release.

- New top-level **Media Galleries** post type with meta-box editor: add images and videos from the Media Library or upload in the same modal, dedupe by attachment ID, drag/Up/Down ordering, association-only removal, per-item caption and image framing/fit controls.
- Per-gallery display settings: autoplay + interval, main overlay arrows, filmstrip overlay arrows, caption overlay.
- Global appearance settings under Settings → Portare Media Gallery with strict sanitizers and fixed local font stacks.
- Shortcode `[portare_media_gallery id="…"]` renders the Portare-style gallery: rounded aspect-ratio stage, overlay caption box (screenshot design), 4-up horizontally scrolling filmstrip, main/strip arrows, fade/slide transitions, on-load effects, keyboard nav, swipe, reduced motion, live status and visible error handling.
- Video support in the stage with native controls (`playsinline`, `preload=metadata`) and first-frame filmstrip badges; switching away pauses/removes the video.
- Viewport-fit scaling ported for the `pmg` prefix: measures live sticky/overlay header, caps only the media block width while preserving aspect ratio and the 44 px thumbnail floor, re-measures on resize/orientation/header/font changes, and adds matching `#link` landing clearance for gallery-hosting anchors.
- Mobile layout: one responsive gallery, compact 10 px filmstrip gaps, 14 px caption text and stage-width caption box so captions do not collide with center arrows.
- Standalone tests (160 assertions) and real Chromium browser test (viewport matrix, resize round-trip, interactions, video, failure state).
