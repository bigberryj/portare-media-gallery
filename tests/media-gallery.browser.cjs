'use strict';
// Real Chromium browser test against the PHP-rendered fixture and local media.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = process.env.PMG_SCREENSHOTS || path.join(__dirname, 'artifacts');
const fixtureHtml = path.join(__dirname, 'fixtures', 'gallery.html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (error, buffer) => {
    if (error) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.end(buffer);
  });
});

(async () => {
  if (!fs.existsSync(fixtureHtml)) {
    throw new Error('Missing tests/fixtures/gallery.html — run php tests/render-fixture.php first');
  }
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/tests/fixtures/gallery.html`;
  const executablePath = fs.existsSync('/usr/sbin/chromium') ? '/usr/sbin/chromium' : undefined;
  const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  fs.mkdirSync(output, { recursive: true });
  const failures = [];

  async function openPage(viewport, options = {}) {
    const context = await browser.newContext({ viewport, ...options });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(String(error.stack || error.message)));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('.pmg.pmg-initialized');
    await page.waitForFunction(() => {
      const root = document.querySelector('.pmg[data-pmg]');
      return root && root.dataset.pmgViewport === 'ready';
    }, { timeout: 10000 });
    await page.waitForFunction(() => {
      const img = document.querySelector('.pmg-main-image');
      return img && img.complete && img.naturalWidth > 0;
    }, { timeout: 10000 });
    return { context, page, pageErrors };
  }

  async function geometry(page) {
    return page.evaluate(() => {
      const rootEl = document.querySelector('.pmg[data-pmg]');
      const headerRow = document.querySelector('.ct-sticky-container > [data-sticky]');
      const stage = rootEl.querySelector('.pmg-stage');
      const stripNav = rootEl.querySelector('.pmg-thumbnail-nav');
      const strip = rootEl.querySelector('.pmg-thumbnails');
      const thumbs = [...rootEl.querySelectorAll('.pmg-thumb')];
      const caption = rootEl.querySelector('.pmg-caption');
      const navs = [...rootEl.querySelectorAll('.pmg-nav')].map(n => n.getBoundingClientRect());
      const covered = r => navs.some(n => r.x < n.x + n.width && n.x < r.x + r.width && r.y < n.y + n.height && n.y < r.y + r.height);
      const free = thumbs.find(t => !covered(t.getBoundingClientRect())) || thumbs[0];
      const fb = free.getBoundingClientRect();
      const hit = document.elementFromPoint(fb.x + fb.width / 2, fb.y + fb.height / 2);
      const s = stage.getBoundingClientRect();
      const sn = stripNav.getBoundingClientRect();
      const c = caption ? caption.getBoundingClientRect() : null;
      const cs = getComputedStyle(stage);
      const ccs = caption ? getComputedStyle(caption) : null;
      return {
        headerBottom: headerRow.getBoundingClientRect().bottom,
        stageTop: s.top, stageBottom: s.bottom, stageLeft: s.left, stageWidth: s.width, stageHeight: s.height,
        stripBottom: sn.bottom, stripScrollWidth: strip.scrollWidth, stripClientWidth: strip.clientWidth,
        aspect: s.width / s.height,
        thumbCount: thumbs.length,
        firstThumbWidth: thumbs[0].getBoundingClientRect().width,
        hitIsThumb: !!hit && free.contains(hit),
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        visualWidthVar: rootEl.style.getPropertyValue('--pmg-visual-width') || '',
        viewportReady: rootEl.dataset.pmgViewport,
        radius: cs.borderRadius,
        gap: getComputedStyle(strip).gap,
        thumbRadius: getComputedStyle(thumbs[0]).borderRadius,
        caption: caption ? {
          text: caption.textContent, hidden: caption.hidden,
          bg: ccs.backgroundColor, color: ccs.color, fontSize: ccs.fontSize,
          leftOffset: c.left - s.left, topOffset: c.top - s.top,
          inside: c.left >= s.left - 1 && c.right <= s.right + 1 && c.top >= s.top - 1 && c.bottom <= s.bottom + 1,
        } : null,
        viewportHeight: innerHeight,
      };
    });
  }

  try {
    /* Static viewport matrix */
    const viewports = [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'short-desktop', width: 1440, height: 650 },
      { name: 'phone', width: 390, height: 844 },
      { name: 'phone-landscape', width: 844, height: 390 },
    ];
    for (const vp of viewports) {
      const { context, page, pageErrors } = await openPage({ width: vp.width, height: vp.height });
      const g = await geometry(page);
      const label = vp.name;
      assert.equal(g.overflow, false, `${label}: horizontal overflow`);
      assert.ok(g.stageTop >= g.headerBottom - 1.5, `${label}: stage under header ${JSON.stringify(g)}`);
      assert.ok(g.stripBottom <= g.viewportHeight, `${label}: filmstrip below viewport ${JSON.stringify(g)}`);
      assert.ok(Math.abs(g.aspect - 1.64) < 0.02, `${label}: aspect ratio changed (${g.aspect})`);
      assert.equal(g.thumbCount, 6, `${label}: thumbnail count`);
      assert.ok(g.firstThumbWidth >= 44, `${label}: thumb under 44px (${g.firstThumbWidth})`);
      assert.equal(g.hitIsThumb, true, `${label}: thumbnail not hit-testable`);
      assert.equal(g.viewportReady, 'ready', `${label}: readiness sentinel`);
      assert.equal(g.radius, '24px', `${label}: stage radius`);
      assert.equal(g.thumbRadius, '8px', `${label}: thumb radius`);
      assert.equal(g.gap, vp.width <= 767 ? '10px' : '20px', `${label}: thumb gap`);
      assert.ok(g.stripScrollWidth > g.stripClientWidth, `${label}: filmstrip should scroll`);
      assert.ok(g.caption && !g.caption.hidden, `${label}: caption visible`);
      assert.match(g.caption.text, /Maple Grain Style Portare/);
      assert.equal(g.caption.bg, 'rgb(0, 0, 0)', `${label}: caption background`);
      assert.equal(g.caption.color, 'rgb(255, 255, 255)', `${label}: caption colour`);
      assert.equal(g.caption.fontSize, vp.width <= 767 ? '14px' : '16px', `${label}: caption size`);
      assert.equal(g.caption.inside, true, `${label}: caption inside stage ${JSON.stringify(g.caption)}`);
      const expectedLeft = Math.max(12, g.stageWidth * 0.08);
      const expectedTop = Math.max(12, g.stageHeight * 0.10);
      assert.ok(Math.abs(g.caption.leftOffset - expectedLeft) < 2, `${label}: caption left offset (${g.caption.leftOffset} vs ${expectedLeft})`);
      assert.ok(Math.abs(g.caption.topOffset - expectedTop) < 2, `${label}: caption top offset (${g.caption.topOffset} vs ${expectedTop})`);
      assert.equal(pageErrors.length, 0, `${label}: page errors ${pageErrors.join('; ')}`);
      await page.screenshot({ path: path.join(output, `${vp.name}.png`) });
      console.log('PASS viewport', label, JSON.stringify({ stageWidth: Math.round(g.stageWidth), stripBottom: Math.round(g.stripBottom), cap: g.visualWidthVar || 'natural' }));
      await context.close();
    }

    /* Interaction, video, error handling and strip scrolling */
    {
      const { context, page, pageErrors } = await openPage({ width: 1440, height: 900 });
      assert.equal(await page.locator('.pmg-main-image').getAttribute('src'), 'media/photo-1.svg');
      await page.locator('.pmg-next').click();
      await page.waitForFunction(() => document.querySelector('.pmg-main-image')?.getAttribute('src') === 'media/photo-2.svg');
      await page.waitForFunction(() => document.querySelectorAll('.pmg-main-image').length === 1);
      assert.equal(await page.locator('.pmg-caption').textContent(), 'Walnut grain table');
      assert.equal(await page.locator('.pmg-thumb[data-index="1"]').getAttribute('aria-pressed'), 'true');
      assert.equal((await page.locator('.pmg-status').textContent()).trim(), 'Image 2 of 6');
      console.log('PASS main arrows / caption update / status');

      const beforeScroll = await page.locator('.pmg-main-image').getAttribute('src');
      await page.locator('.pmg-strip-next').click();
      await page.waitForFunction(() => document.querySelector('.pmg-thumbnails').scrollLeft > 0);
      assert.equal(await page.locator('.pmg-main-image').getAttribute('src'), beforeScroll);
      await page.locator('.pmg-strip-prev').click();
      await page.waitForFunction(() => document.querySelector('.pmg-thumbnails').scrollLeft < 2);
      console.log('PASS strip arrows scroll without changing main media');

      // Swipe gesture on the stage image
      const box = await page.locator('.pmg-stage').boundingBox();
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6, { steps: 6 });
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector('.pmg-main-image')?.getAttribute('src') === 'media/photo-3.svg');
      assert.equal(await page.locator('.pmg-caption').textContent(), 'Lakeside setting');
      console.log('PASS swipe gesture advances slide');

      // Keyboard navigation through the filmstrip to the final video slide
      await page.locator('.pmg-thumb').first().focus();
      await page.keyboard.press('End');
      await page.waitForFunction(() => !!document.querySelector('.pmg-main-video'), { timeout: 10000 });
      await page.waitForFunction(() => {
        const v = document.querySelector('.pmg-main-video');
        return v && v.readyState >= 1;
      }, { timeout: 10000 });
      assert.equal(await page.locator('.pmg-caption').textContent(), 'Walkthrough video');
      assert.equal(await page.locator('.pmg-thumb[data-index="5"]').getAttribute('aria-pressed'), 'true');
      assert.equal((await page.locator('.pmg-status').textContent()).trim(), 'Video 6 of 6');
      const videoState = await page.evaluate(() => {
        const v = document.querySelector('.pmg-main-video');
        const layer = v.closest('.pmg-slide');
        v.muted = true;
        return {
          controls: v.controls, paused: v.paused, fit: v.getAttribute('data-pmg-fit'),
          background: layer.getAttribute('data-pmg-background'),
          duration: v.duration,
        };
      });
      assert.equal(videoState.controls, true);
      assert.equal(videoState.paused, true);
      assert.equal(videoState.fit, 'contain');
      assert.equal(videoState.background, 'black');
      await page.evaluate(() => document.querySelector('.pmg-main-video').play());
      await page.waitForFunction(() => document.querySelector('.pmg-main-video').currentTime > 0.1, { timeout: 10000 });
      await page.waitForFunction(() => !document.querySelector('.pmg-outgoing-image, .pmg-outgoing-video'), { timeout: 10000 });
      await page.screenshot({ path: path.join(output, 'video-slide.png') });
      console.log('PASS video slide playback with controls, fit and background');

      await page.locator('.pmg-prev').click();
      await page.waitForFunction(() => document.querySelector('.pmg-main-image')?.getAttribute('src') === 'media/photo-5.svg');
      assert.equal(await page.locator('.pmg-main-video').count(), 0);
      assert.equal(await page.locator('.pmg-caption').textContent(), 'Fifth image');
      console.log('PASS switching back from video removes it and restores image');

      // Failed image request must retain the previous item and show a visible error.
      const priorSrc = await page.locator('.pmg-main-image').getAttribute('src');
      const priorCaption = await page.locator('.pmg-caption').textContent();
      await page.route('**/media/photo-1.svg*', route => route.abort());
      await page.evaluate(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        const node = rootEl.querySelector('.pmg-data');
        const data = JSON.parse(node.textContent);
        data.slides[0].src = 'media/missing-image.svg';
        window.PortareMediaGallery.destroy(rootEl);
        node.textContent = JSON.stringify(data);
        window.PortareMediaGallery.init();
      });
      await page.locator('.pmg-thumb[data-index="0"]').click();
      await page.waitForSelector('.pmg-error:not([hidden])', { timeout: 10000 });
      assert.equal(await page.locator('.pmg-main-image').getAttribute('src'), priorSrc);
      assert.equal(await page.locator('.pmg-caption').textContent(), priorCaption);
      assert.ok((await page.locator('.pmg-error').textContent()).includes('could not be loaded'));
      console.log('PASS load failure keeps prior media and shows visible error');
      await page.unrouteAll();
      assert.equal(pageErrors.length, 0, `interaction page errors: ${pageErrors.join('; ')}`);
      await context.close();
    }

    /* Resize round-trip: shrink -> cap, grow -> cap lifted, shrink -> cap again */
    {
      const { context, page, pageErrors } = await openPage({ width: 1440, height: 1100 });
      const readVar = () => page.evaluate(() => document.querySelector('.pmg[data-pmg]').style.getPropertyValue('--pmg-visual-width').trim());
      await page.waitForTimeout(150);
      const largeStart = await readVar();
      assert.equal(largeStart, '', 'tall viewport should use natural width');
      const tallOk = await page.evaluate(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        const stage = rootEl.querySelector('.pmg-stage').getBoundingClientRect();
        const strip = rootEl.querySelector('.pmg-thumbnail-nav').getBoundingClientRect();
        return strip.bottom - stage.top <= innerHeight - 80 - 40 + 2;
      });
      assert.equal(tallOk, true, 'tall viewport fits without cap');
      await page.setViewportSize({ width: 1440, height: 620 });
      await page.waitForFunction(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        return rootEl.dataset.pmgViewport === 'ready' && rootEl.style.getPropertyValue('--pmg-visual-width').trim() !== '';
      }, { timeout: 10000 });
      const capped = await readVar();
      assert.notEqual(capped, '', 'short viewport applies a width cap');
      const shortG = await geometry(page);
      assert.ok(shortG.stripBottom <= 620, 'short viewport filmstrip fits');
      assert.ok(Math.abs(shortG.aspect - 1.64) < 0.02, 'capped aspect ratio preserved');
      await page.setViewportSize({ width: 1440, height: 1100 });
      await page.waitForFunction(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        return rootEl.dataset.pmgViewport === 'ready' && rootEl.style.getPropertyValue('--pmg-visual-width').trim() === '';
      }, { timeout: 10000 });
      assert.equal(await readVar(), '', 'growing lifts the cap');
      await page.setViewportSize({ width: 1440, height: 620 });
      await page.waitForFunction(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        return rootEl.dataset.pmgViewport === 'ready' && rootEl.style.getPropertyValue('--pmg-visual-width').trim() !== '';
      }, { timeout: 10000 });
      assert.notEqual(await readVar(), '', 'shrinking re-applies the cap');
      assert.equal(pageErrors.length, 0, `resize page errors: ${pageErrors.join('; ')}`);
      console.log('PASS resize round-trip tall -> short -> tall -> short');
      await context.close();
    }

    /* Overlay-header clearance: a gallery at document top gains top clearance, then loses it when the page layout clears the header */
    {
      const { context, page, pageErrors } = await openPage({ width: 1440, height: 900 });
      await page.evaluate(() => {
        document.getElementById('main').style.paddingTop = '0px';
        window.dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        const head = document.querySelector('.ct-sticky-container > [data-sticky]').getBoundingClientRect();
        const stage = rootEl.querySelector('.pmg-stage').getBoundingClientRect();
        return rootEl.style.getPropertyValue('--pmg-header-clearance').trim() !== '' && stage.top >= head.bottom + 19;
      }, { timeout: 10000 });
      const cleared = await geometry(page);
      assert.ok(cleared.stageTop >= cleared.headerBottom + 19, 'stage clears overlay header');
      assert.ok(cleared.stripBottom <= cleared.viewportHeight, 'filmstrip still fits after clearance');
      await page.evaluate(() => {
        document.getElementById('main').style.paddingTop = '';
        window.dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(() => !document.querySelector('.pmg[data-pmg]').style.getPropertyValue('--pmg-header-clearance').trim(), { timeout: 10000 });
      assert.equal(pageErrors.length, 0, `clearance page errors: ${pageErrors.join('; ')}`);
      console.log('PASS overlay header clearance applied and removed on layout round-trip');
      await context.close();
    }

    console.log('ALL BROWSER CHECKS PASSED');
  } catch (error) {
    failures.push(error);
    console.error('FAIL', error.stack || error.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
})();
