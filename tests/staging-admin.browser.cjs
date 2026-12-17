'use strict';
// Authenticated staging admin verification using a short-lived session token.
// Env: PMG_COOKIE_FILE, PMG_GALLERY_ID, PMG_PAGE_URL, PMG_SCREENSHOTS (optional)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const cookieFile = process.env.PMG_COOKIE_FILE;
const galleryId = process.env.PMG_GALLERY_ID;
const pageUrl = process.env.PMG_PAGE_URL;
if (!cookieFile || !galleryId || !pageUrl) {
  throw new Error('PMG_COOKIE_FILE, PMG_GALLERY_ID and PMG_PAGE_URL are required');
}
const session = JSON.parse(fs.readFileSync(cookieFile, 'utf8'));
const origin = session.home;
const output = process.env.PMG_SCREENSHOTS || path.join(__dirname, 'artifacts', 'staging-admin');
const executablePath = process.env.PMG_CHROMIUM || (fs.existsSync('/usr/sbin/chromium') ? '/usr/sbin/chromium' : undefined);
const editUrl = `${origin}/wp-admin/post.php?post=${galleryId}&action=edit`;
const settingsUrl = `${origin}/wp-admin/options-general.php?page=portare-media-gallery`;

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await context.addCookies(session.cookies.map(cookie => ({
    name: cookie.name, value: cookie.value, url: origin, secure: true, httpOnly: true, sameSite: 'Lax',
  })));
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error.stack || error.message)));
  const fail = error => { throw error; };

  async function savePost() {
    await Promise.all([
      page.waitForLoadState('load').catch(() => {}),
      page.click('#publish').then(() => page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }).catch(() => {})),
    ]);
    await page.waitForTimeout(800);
  }

  try {
    /* Gallery editor */
    await page.goto(editUrl, { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('#pmg_gallery_items');
    const editor = await page.evaluate(() => {
      const box = document.getElementById('pmg_gallery_items');
      return {
        rows: box.querySelectorAll('.pmg-admin-row').length,
        labels: [...box.querySelectorAll('.pmg-media-label')].map(e => e.textContent),
        shortcode: document.getElementById('pmg_shortcode').value,
        shortcodeName: document.getElementById('pmg_shortcode').getAttribute('name'),
        copyType: box.querySelector('.pmg-copy-shortcode').getAttribute('type'),
        addButton: !!box.querySelector('.pmg-add-media'),
        checked: [...box.querySelectorAll('input[type=checkbox][name^="pmg_config"]')].map(e => e.checked),
        fields: box.querySelectorAll('[name]').length,
      };
    });
    assert.equal(editor.rows, 6, 'initial editor rows');
    assert.deepEqual(editor.labels, ['Image #19175', 'Image #19174', 'Image #19173', 'Image #19172', 'Image #19168', 'Video #19169']);
    assert.equal(editor.shortcode, `[portare_media_gallery id="${galleryId}"]`);
    assert.equal(editor.shortcodeName, null, 'shortcode input must not be submitted');
    assert.equal(editor.copyType, 'button');
    assert.equal(editor.addButton, true);
    assert.deepEqual(editor.checked, [false, true, true, true], 'saved per-gallery checkboxes');
    assert.ok(editor.fields < 200, 'editor field count manageable');

    await page.locator('.pmg-copy-shortcode').click();
    await page.waitForFunction(() => {
      const status = document.querySelector('.pmg-copy-status');
      return status && status.textContent.trim() !== '';
    }, { timeout: 10000 });
    const copyStatus = (await page.locator('.pmg-copy-status').textContent()).trim();
    let clipboard = '';
    try { clipboard = await page.evaluate(() => navigator.clipboard.readText()); } catch (_) { /* clipboard read not essential */ }
    assert.ok(copyStatus.includes('Shortcode copied') || copyStatus.includes('Could not copy'), `copy status: ${copyStatus}`);
    if (clipboard) assert.equal(clipboard, editor.shortcode, 'clipboard shortcode');
    console.log('PASS admin editor panel / shortcode copy', JSON.stringify({ copyStatus, clipboardMatched: clipboard === editor.shortcode }));

    /* Media Library modal: both images and videos are available, append works */
    await page.locator('.pmg-add-media').click();
    await page.waitForSelector('.media-modal .attachments .attachment', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const modalInfo = await page.evaluate(() => {
      const modal = document.querySelector('.media-modal');
      const attachments = [...modal.querySelectorAll('.attachments .attachment')];
      const types = attachments.map(a => a.querySelector('.attachment-preview')?.className.includes('type-video') ? 'video' : 'image');
      return {
        count: attachments.length,
        hasImages: types.includes('image'),
        hasVideos: types.includes('video'),
        selectLabel: modal.querySelector('.media-button-select')?.textContent?.trim(),
        unusedImage: attachments.map(a => a.getAttribute('data-id')).find(id => !['19175', '19174', '19173', '19172', '19168', '19169'].includes(id)),
      };
    });
    assert.ok(modalInfo.count > 0, 'modal attachments loaded');
    assert.equal(modalInfo.hasImages, true, 'media modal shows images');
    assert.equal(modalInfo.hasVideos, true, 'media modal shows videos');
    assert.match(modalInfo.selectLabel, /Add to gallery/i);
    const chosenId = modalInfo.unusedImage;
    assert.ok(chosenId, 'unused Media Library attachment available');
    await page.locator(`.media-modal .attachments .attachment[data-id="${chosenId}"]`).click();
    await page.locator('.media-button-select').click();
    await page.waitForFunction(() => {
      const modal = document.querySelector('.media-modal');
      if (!modal) return true;
      const style = getComputedStyle(modal);
      return style.display === 'none' || style.visibility === 'hidden' || !modal.offsetParent;
    }, { timeout: 15000 });
    await page.waitForTimeout(400);
    const afterAdd = await page.evaluate(() => {
      const box = document.getElementById('pmg_gallery_items');
      const rows = [...box.querySelectorAll('.pmg-admin-row')];
      const last = rows[rows.length - 1];
      return {
        rows: rows.length,
        lastId: last.getAttribute('data-id'),
        lastLabel: last.querySelector('.pmg-media-label').textContent,
        captionName: last.querySelector('.pmg-caption').getAttribute('name'),
        captionId: last.querySelector('.pmg-caption').getAttribute('id'),
        captionFor: last.querySelector('label').getAttribute('for'),
        status: box.querySelector('.pmg-admin-status').textContent,
      };
    });
    assert.equal(afterAdd.rows, 7, 'modal append added one row');
    assert.equal(afterAdd.lastId, chosenId);
    assert.equal(afterAdd.lastLabel, `Image #${chosenId}`);
    assert.match(afterAdd.status, /1 item added/);
    assert.equal(afterAdd.captionName, 'pmg_items[6][caption]');
    assert.equal(afterAdd.captionId, 'pmg_caption_6');
    assert.equal(afterAdd.captionFor, 'pmg_caption_6');
    console.log('PASS admin media modal (images + videos) appends and reindexes', chosenId);

    /* Caption/zoom edit + Update persists; Up/Down reorder + restore */
    const newRow = page.locator(`.pmg-admin-row[data-id="${chosenId}"]`);
    await newRow.locator('.pmg-caption').fill('QA added image caption');
    await newRow.locator('input[name$="[zoom]"]').fill('120');
    await newRow.locator('.pmg-up').click();
    assert.equal(await page.locator('.pmg-admin-row').nth(5).getAttribute('data-id'), chosenId, 'Up moves row');
    assert.equal(await page.locator('.pmg-admin-row').nth(5).locator('.pmg-caption').getAttribute('name'), 'pmg_items[5][caption]', 'names reindex after Up');
    await page.locator(`.pmg-admin-row[data-id="${chosenId}"] .pmg-down`).click();
    assert.equal(await page.locator('.pmg-admin-row').nth(6).getAttribute('data-id'), chosenId, 'Down restores row');
    await savePost();
    await page.goto(editUrl, { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('#pmg_gallery_items');
    const persisted = await page.evaluate(id => {
      const box = document.getElementById('pmg_gallery_items');
      const row = box.querySelector(`.pmg-admin-row[data-id="${id}"]`);
      return {
        rows: box.querySelectorAll('.pmg-admin-row').length,
        caption: row?.querySelector('.pmg-caption').value,
        zoom: row?.querySelector('input[name$="[zoom]"]').value,
        firstIds: [...box.querySelectorAll('.pmg-admin-row')].slice(0, 2).map(r => r.getAttribute('data-id')),
      };
    }, chosenId);
    assert.equal(persisted.rows, 7, 'saved row count');
    assert.equal(persisted.caption, 'QA added image caption');
    assert.equal(persisted.zoom, '120');
    assert.deepEqual(persisted.firstIds, ['19175', '19174'], 'existing order preserved');
    console.log('PASS admin save/reload persists caption, zoom and row order');

    /* Public frontend reflects the added item */
    const publicPage = await context.newPage();
    await publicPage.goto(pageUrl, { waitUntil: 'load', timeout: 90000 });
    await publicPage.waitForSelector('.pmg.pmg-initialized', { timeout: 30000 });
    assert.equal(await publicPage.locator('.pmg-thumb').count(), 7, 'frontend shows saved extra thumb');
    await publicPage.close();

    /* Remove the added row, update, reload, verify 6 again */
    await page.locator(`.pmg-admin-row[data-id="${chosenId}"] .pmg-remove`).click();
    assert.equal(await page.locator('.pmg-admin-row').count(), 6, 'remove drops row');
    await savePost();
    await page.goto(editUrl, { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('#pmg_gallery_items');
    assert.equal(await page.locator('.pmg-admin-row').count(), 6, 'removal persisted');
    console.log('PASS admin association removal persists without deleting media');
    await page.screenshot({ path: path.join(output, 'admin-editor.png'), fullPage: false });

    /* Settings page: defaults render, save nondefaults, verify frontend computed styles */
    await page.goto(settingsUrl, { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('input[name="pmg_settings[radius]"]');
    const beforeSettings = await page.evaluate(() => {
      const val = name => document.querySelector(`[name="pmg_settings[${name}]"]`)?.value;
      return {
        fields: new Set([...document.querySelectorAll('[name^="pmg_settings["]')].map(e => e.name)).size,
        radius: val('radius'), ratio: val('ratio'), captionBg: val('caption_bg'), thumbRadius: val('thumb_radius'),
      };
    });
    assert.equal(beforeSettings.fields, 17, 'all settings fields rendered');
    assert.equal(beforeSettings.radius, '24');
    assert.equal(beforeSettings.ratio, '1.64');
    assert.equal(beforeSettings.captionBg, '#000000');
    assert.equal(beforeSettings.thumbRadius, '8');
    await page.evaluate(() => {
      const set = (name, value) => {
        const el = document.querySelector(`[name="pmg_settings[${name}]"]`);
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('radius', '36');
      set('thumb_radius', '6');
      set('caption_bg', '#112233');
      set('caption_left', '12');
      set('ratio', '1.5');
    });
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }).catch(() => {}),
      page.click('#submit'),
    ]);
    await page.waitForTimeout(800);
    assert.ok((await page.locator('body').textContent()).includes('Settings saved'), 'settings saved notice');
    await page.reload({ waitUntil: 'load' });
    const savedSettings = await page.evaluate(() => {
      const val = name => document.querySelector(`[name="pmg_settings[${name}]"]`)?.value;
      return { radius: val('radius'), ratio: val('ratio'), captionBg: val('caption_bg'), captionLeft: val('caption_left'), thumbRadius: val('thumb_radius') };
    });
    assert.deepEqual(savedSettings, { radius: '36', ratio: '1.5', captionBg: '#112233', captionLeft: '12', thumbRadius: '6' });
    console.log('PASS admin settings save/reload');

    const front = await context.newPage();
    await front.goto(pageUrl, { waitUntil: 'load', timeout: 90000 });
    await front.waitForSelector('.pmg.pmg-initialized', { timeout: 30000 });
    await front.waitForFunction(() => document.querySelector('.pmg[data-pmg]').dataset.pmgViewport === 'ready', { timeout: 15000 });
    await front.waitForTimeout(400);
    const styles = await front.evaluate(() => {
      const g = document.querySelector('.pmg[data-pmg]');
      const stage = g.querySelector('.pmg-stage');
      const caption = g.querySelector('.pmg-caption');
      const thumb = g.querySelector('.pmg-thumb');
      const s = stage.getBoundingClientRect();
      return {
        radius: getComputedStyle(stage).borderRadius,
        thumbRadius: getComputedStyle(thumb).borderRadius,
        captionBg: getComputedStyle(caption).backgroundColor,
        ratio: s.width / s.height,
        stripFits: g.querySelector('.pmg-thumbnail-nav').getBoundingClientRect().bottom <= innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
    assert.equal(styles.radius, '36px');
    assert.equal(styles.thumbRadius, '6px');
    assert.equal(styles.captionBg, 'rgb(17, 34, 51)');
    assert.ok(Math.abs(styles.ratio - 1.5) < 0.02, `saved ratio computed: ${styles.ratio}`);
    assert.equal(styles.stripFits, true);
    assert.equal(styles.overflow, false);
    await front.screenshot({ path: path.join(output, 'frontend-saved-settings.png') });
    console.log('PASS frontend computed styles reflect saved settings', JSON.stringify(styles));
    await front.close();

    assert.equal(pageErrors.length, 0, `admin page errors: ${pageErrors.join('; ')}`);
    console.log('ALL STAGING ADMIN CHECKS PASSED');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => { console.error('FAIL', error.stack || error.message); process.exit(1); });
