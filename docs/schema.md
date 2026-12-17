# Storage schema

No custom database tables. Everything lives in standard WordPress records.

## Custom post type: `pmg_gallery`

| Field | Value |
|---|---|
| `public` | false (admin-managed; displayed only via shortcode) |
| `show_ui` | true (top-level menu: **Media Galleries**) |
| `supports` | `title` only (accessible label; not rendered as a visible heading) |
| `show_in_rest` | false |
| Capability type | `post` / `map_meta_cap` true |

Gallery rows are never publicly queryable on a front end URL; `[portare_media_gallery id="…"]` renders published galleries only.

## Post meta

### `_pmg_config` (array)

| Key | Type | Default | Values |
|---|---|---|---|
| `autoplay` | int 0/1 | 0 | literal `1` required |
| `interval` | float | 5 | clamped 1–120 seconds |
| `main_arrows` | int 0/1 | 1 | main stage overlay arrows |
| `thumb_arrows` | int 0/1 | 1 | filmstrip overlay arrows |
| `captions` | int 0/1 | 1 | caption overlay on/off |

### `_pmg_items` (ordered array, max 60 rows)

| Key | Type | Default | Notes |
|---|---|---|---|
| `id` | int | — | Attachment ID; must be an image or video attachment; deduped |
| `caption` | string | `''` | Plain text, HTML stripped, newlines preserved, max 500 chars |
| `x` | float | 50 | Horizontal focus %, clamped 0–100 (images) |
| `y` | float | 50 | Vertical focus %, clamped 0–100 (images) |
| `zoom` | float | 100 | Zoom %, clamped 100–200 (images) |
| `fit` | string | `cover` | `cover` or `contain` |
| `fit_background` | string | `blur` | `blur`, `white`, `black`; videos treat blur as black |

Invalid/unsupported attachments are dropped at save and at render time. Removing a row never touches the attachment.

## Option: `pmg_settings` (array)

Registered with the Settings API and sanitized by `PMG::sanitize_settings`.

| Key | Type | Default | Constraints |
|---|---|---|---|
| `font` | string | `inherit` | `inherit`, `system`, `sans`, `serif` (fixed stacks) |
| `radius` | float | 24 | 0–100 px |
| `thumb_radius` | float | 8 | 0–50 px |
| `thumb_gap` | float | 20 | 0–60 px |
| `text_size` | float | 16 | 10–48 px |
| `line_height` | float | 1.35 | 1–3 |
| `caption_color` | hex | `#ffffff` | strict `#rrggbb` |
| `caption_bg` | hex | `#000000` | strict `#rrggbb` |
| `caption_left` | float | 8 | 0–40 % |
| `caption_top` | float | 10 | 0–40 % |
| `caption_max_width` | float | 60 | 20–100 % |
| `accent` | hex | `#7eaf80` | strict `#rrggbb` |
| `transition` | string | `fade` | `fade`, `slide`, `none` |
| `duration` | float | 250 | 0–2000 ms |
| `load_effect` | string | `none` | `none`, `fade`, `rise` |
| `ratio` | float | 1.64 | 0.5–3 |
| `text_fade` | int 0/1 | 1 | literal `1` required |
