# Deployment (Portare staging)

Approved target: `https://portare.up.railway.app` — Railway project `portare-staging`, service `liveedge-web`. WordPress environment is `staging`. Do not deploy to `liveedgedesign.com` or production.

## Plugin install/update pattern

Use the same archive → base64 → `railway ssh` → `unzip` pattern as the other Portare plugins (`~/projects/portare-media-gallery` is the source of truth):

1. Commit and push the feature branch; build `git archive --format=zip --prefix=portare-media-gallery/ HEAD`.
2. Push the archive through `railway ssh ... -- sh -c "base64 -d > /var/www/html/wp-content/plugins/.pmg-upload.zip"`, verify SHA-256, unzip into `wp-content/plugins/`, lint every PHP file, delete the upload zip.
3. Activate with `wp plugin activate portare-media-gallery` (already active on updates). Verify version in `wp plugin list`.
4. No options are created on activation; `pmg_settings` is absent until an operator saves the appearance page. No custom tables, no rewrites, no cron events.

Rollback: deactivate the plugin (shortcodes stop rendering; galleries/settings/media are retained), or re-unzip the previous release archive. Uninstalling retains galleries, captions, settings and Media Library files by design.

## Staging verification runbook

Temporary QA content is created and deleted around verification; never leave QA posts behind and restore any test option to its exact prior state (absent vs defaults).

- `tests/staging-public.browser.cjs` — `PMG_STAGING_URL=<temp page URL>`; checks desktop/short-desktop/phone/landscape viewports against the live Blocksy header, caption geometry/styles, filmstrip overflow, arrow/caption/status updates, video slide metadata/controls/playback, and `#anchor` landing.
- `tests/staging-admin.browser.cjs` — uses a short-lived admin session cookie file outside Git (`PMG_COOKIE_FILE`), `PMG_GALLERY_ID`, `PMG_PAGE_URL`; checks the gallery editor, shortcode copy, Media Library modal (images + videos), add/reorder/save/reload/remove persistence, settings page save/reload and computed frontend styles after saving. Restore `pmg_settings` to its exact prior state and revoke only the created session token afterwards.
- Test media used for staging QA are existing Media Library attachments only; verification may add them to a temporary gallery, never delete or modify media files.
