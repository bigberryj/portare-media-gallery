# Portare Media Gallery

A standalone WordPress plugin for custom **image and video galleries**. Build a gallery from Media Library images/videos (or upload new ones), then place it anywhere with a shortcode:

```
[portare_media_gallery id="123"]
```

The gallery matches the Portare product gallery look and behaviour (rounded main stage, overlay arrows, 4-up scrollable filmstrip, keyboard/swipe navigation, transition + load effects, per-item focus/zoom/fit) plus the screenshot-style caption overlay and viewport-fit scaling below the site header. It has **no WooCommerce dependency** and can run alongside `portare-product-gallery` (separate `pmg` prefix/assets).

## Install

1. Copy the `portare-media-gallery` folder into `wp-content/plugins/` (or upload the release ZIP under Plugins → Add New → Upload Plugin).
2. Activate **Portare Media Gallery**.
3. Go to **Media Galleries → Add New Gallery**.

## Create a gallery

- Give the gallery a title (used as the accessible label; the gallery itself shows only media and captions).
- Click **Add images & videos** — select existing Media Library images/videos or upload new files in the same media modal. Only image and video attachments are accepted; duplicates and other file types are skipped with a visible status message.
- For each item:
  - **Caption**: plain text shown over the main item in a black overlay box (line breaks preserved, up to 500 characters, HTML stripped).
  - **Horizontal focus (%) / Vertical focus (%) / Zoom (%)**: framing for images (`50/50/100` default; vertical images often look best around `50/40/120–160`).
  - **Display**: `Fill frame / crop` (default) or `Fit whole image` (with **Fit background** Blurred image / White / Black; blurred falls back to black for videos).
- Reorder with drag-and-drop or Up/Down. **Remove** only removes the gallery association; it never deletes the Media Library file.
- Per-gallery display settings: autoplay rotation, autoplay interval, main overlay arrows, filmstrip overlay arrows, caption overlay.
- Publish, then copy the shortcode from the editor or the **Shortcode** column in the gallery list.

Paste the shortcode into a **Brizy Shortcode element** or a WordPress **Shortcode** block.

## Global appearance

**Settings → Portare Media Gallery** controls the look for all galleries:

| Setting | Default | Notes |
|---|---|---|
| Font | Inherit | Fixed local stacks only (no remote fonts/arbitrary CSS) |
| Stage corner radius | 24 px | |
| Thumbnail radius / gap | 8 px / 20 px | Phone gap tightens to 10 px |
| Caption text size / line height | 16 px / 1.35 | Phone text size is 2 px smaller (min 12 px) |
| Caption text / background colour | `#ffffff` / `#000000` | |
| Caption left / top | 8% / 10% | Minimum 12 px |
| Caption max width | 60% | Phone uses available stage width minus offsets |
| Selected thumbnail accent | `#7eaf80` | |
| Image transition / duration | Fade / 250 ms | Fade, Slide, None |
| On-load effect | None | Fade, Rise |
| Stage aspect ratio | 1.64 | width ÷ height |
| Fade caption text on change | On | |

## Behaviour

- **Scaling**: the gallery measures the live sticky/overlay header and viewport and caps the width of the media block (stage + filmstrip) so both fit in the space below the header. Only the media block scales; the stage keeps its authored aspect ratio (no crop) and filmstrip thumbnails never shrink below the 44 px tap target. Re-measures on resize, orientation change, font load, header changes and gallery insertion. `#link` anchors that host a gallery get a matching landing correction below the header.
- **Mobile**: one responsive gallery (no separate mobile content). Swipe left/right on an image to change items, scroll the filmstrip horizontally, 44 px arrow/thumbnail targets, no horizontal page overflow.
- **Videos**: use native `<video controls playsinline preload="metadata">` in the stage; the filmstrip shows a first-frame thumbnail with a play badge. Selecting another item pauses/removes the video. Video autoplay is never forced.
- **Accessibility**: keyboard arrows/Home/End in the filmstrip, visible focus rings, `aria-pressed` thumbnails, live status announcements, visible load-error message (previous item retained), reduced-motion support.
- **Errors**: if an item fails to load, the previous item stays visible and a visible error message appears.
- **Limits**: 60 items per gallery; local Media Library images and videos (no external embeds).

## Development / verification

```bash
php qa/lint.php
php tests/run-tests.php
php tests/render-fixture.php > tests/fixtures/gallery.html
node tests/media-gallery.browser.cjs
```

`tests/media-gallery.browser.cjs` uses Playwright/Chromium; `tests/render-fixture.php` renders the fixture through the real PHP renderer using local fixture media.

## Data retention

Uninstalling the plugin does not delete galleries, captions, settings or Media Library files.

## Layout

```
portare-media-gallery.php     Plugin header, constants, bootstrap
includes/class-pmg.php        CPT, sanitizers, shortcode, renderer
includes/class-pmg-admin.php  Gallery editor meta box, save, settings, columns
assets/media-gallery.css      Frontend styles (scoped to .pmg)
assets/media-gallery.js       Frontend gallery engine
assets/viewport.js            Header-aware viewport fitting
assets/admin.css / admin.js   Gallery editor UI
qa/                           PHP lint runner + WordPress test doubles
tests/                        Standalone PHP assertions + Chromium browser test
docs/                         Schema and changelog
```
