'use strict';
// Real staging verification for a published [portare_media_gallery] page.
// Usage: PMG_STAGING_URL=https://portare.up.railway.app/qa-page/ PMG_SCREENSHOTS=/tmp/out node tests/staging-public.browser.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const url = process.env.PMG_STAGING_URL;
if (!url) { throw new Error('PMG_STAGING_URL is required'); }
const output = process.env.PMG_SCREENSHOTS || path.join(__dirname, 'artifacts', 'staging');
const executablePath = process.env.PMG_CHROMIUM || (fs.existsSync('/usr/sbin/chromium') ? '/usr/sbin/chromium' : undefined);
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'short-desktop', width: 1440, height: 650 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'phone-landscape', width: 844, height: 390 },
];

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(String(error.stack || error.message)));
      await page.goto(url, { waitUntil: 'load', timeout: 90000 });
      await page.waitForSelector('.pmg.pmg-initialized', { timeout: 30000 });
      await page.waitForFunction(() => {
        const g = document.querySelector('.pmg[data-pmg]');
        return g && g.dataset.pmgViewport === 'ready';
      }, { timeout: 15000 });
      await page.waitForFunction(() => {
        const img = document.querySelector('.pmg-main-image');
        return img && img.complete && img.naturalWidth > 0;
      }, { timeout: 30000 });
      await page.waitForTimeout(500);

      const g = await page.evaluate(() => {
        const rootEl = document.querySelector('.pmg[data-pmg]');
        const headerBottom = [...document.querySelectorAll('.ct-sticky-container > [data-sticky], header.ct-header [data-device] [data-row]')]
          .reduce((max, el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' ? Math.max(max, r.bottom) : max;
          }, 0);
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
          headerBottom, stageTop: s.top, stageBottom: s.bottom, stageWidth: s.width, stageHeight: s.height,
          stripBottom: sn.bottom, aspect: s.width / s.height,
          thumbCount: thumbs.length, firstThumbWidth: thumbs[0].getBoundingClientRect().width,
          thumbHit: !!hit && free.contains(hit), overflow: document.documentElement.scrollWidth > innerWidth + 1,
          cap: rootEl.style.getPropertyValue('--pmg-visual-width').trim(),
          clearance: rootEl.style.getPropertyValue('--pmg-header-clearance').trim(),
          ready: rootEl.dataset.pmgViewport, radius: cs.borderRadius,
          videoThumbs: rootEl.querySelectorAll('.pmg-thumb-video').length,
          errorVisible: !!rootEl.querySelector('.pmg-error:not([hidden])'),
          caption: caption ? {
            text: caption.textContent, hidden: caption.hidden,
            bg: ccs.backgroundColor, color: ccs.color, fontSize: ccs.fontSize,
            inside: c.left >= s.left - 1 && c.right <= s.right + 1 && c.top >= s.top - 1 && c.bottom <= s.bottom + 1,
          } : null,
          viewportHeight: innerHeight,
        };
      });
      const label = vp.name;
      assert.equal(g.overflow, false, `${label}: horizontal overflow`);
      assert.equal(g.thumbCount, 6, `${label}: thumb count`);
      assert.equal(g.videoThumbs, 1, `${label}: video thumbnail`);
      assert.equal(g.thumbHit, true, `${label}: thumbnail not hit-testable`);
      assert.ok(g.firstThumbWidth >= 44, `${label}: thumb under 44px ${g.firstThumbWidth}`);
      assert.ok(Math.abs(g.aspect - 1.64) < 0.02, `${label}: aspect ${g.aspect}`);
      assert.equal(g.ready, 'ready', `${label}: sentinel`);
      assert.equal(g.radius, '24px', `${label}: radius`);
      assert.ok(g.stageTop >= g.headerBottom + 19, `${label}: stage should clear header (${g.stageTop} vs ${g.headerBottom})`);
      if (g.stripBottom > g.viewportHeight && vp.height <= 500) {
        // Very short landscape phones with a stacked header cannot show the
        // full media block and 44px thumbnails at scroll 0; the page scrolls
        // slightly to reveal the filmstrip. Verify it fits at the page end.
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(400);
        const after = await page.evaluate(() => {
          const headerBottom = [...document.querySelectorAll('.ct-sticky-container > [data-sticky], header.ct-header [data-device] [data-row]')]
            .reduce((max, el) => {
              const r = el.getBoundingClientRect();
              const cs = getComputedStyle(el);
              return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' ? Math.max(max, r.bottom) : max;
            }, 0);
          const stage = document.querySelector('.pmg-stage').getBoundingClientRect();
          const strip = document.querySelector('.pmg-thumbnail-nav').getBoundingClientRect();
          return { headerBottom, stageTop: stage.top, stripBottom: strip.bottom, viewportHeight: innerHeight, scrollY };
        });
        assert.ok(after.stripBottom <= after.viewportHeight + 1, `${label}: filmstrip still below viewport after scroll (${after.stripBottom} > ${after.viewportHeight})`);
        assert.ok(after.stageTop >= after.headerBottom + 18, `${label}: stage under header after scroll (${after.stageTop} vs ${after.headerBottom})`);
        console.log('PASS staging short-viewport scroll fit', label, JSON.stringify(after));
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(200);
      } else {
        assert.ok(g.stripBottom <= g.viewportHeight, `${label}: filmstrip below viewport (${g.stripBottom} > ${g.viewportHeight})`);
      }
      assert.equal(g.errorVisible, false, `${label}: error visible`);
      assert.ok(g.caption && !g.caption.hidden, `${label}: caption visible`);
      assert.match(g.caption.text, /^Maple Grain Style Portare/);
      assert.equal(g.caption.bg, 'rgb(0, 0, 0)', `${label}: caption background`);
      assert.equal(g.caption.color, 'rgb(255, 255, 255)', `${label}: caption colour`);
      assert.equal(g.caption.fontSize, vp.width <= 767 ? '14px' : '16px', `${label}: caption size`);
      assert.equal(g.caption.inside, true, `${label}: caption inside stage`);
      assert.equal(pageErrors.length, 0, `${label}: page errors ${pageErrors.join('; ')}`);
      await page.screenshot({ path: path.join(output, `staging-${vp.name}.png`) });
      console.log('PASS staging viewport', label, JSON.stringify({ stageTop: Math.round(g.stageTop), stageWidth: Math.round(g.stageWidth), stripBottom: Math.round(g.stripBottom), headerBottom: Math.round(g.headerBottom), cap: g.cap || 'natural', clearance: g.clearance || '0' }));

      if (vp.name === 'desktop') {
        await page.locator('.pmg-next').click();
        await page.waitForFunction(() => document.querySelector('.pmg-caption')?.textContent === 'Mountain lake resort bar', { timeout: 10000 });
        assert.equal(await page.locator('.pmg-thumb[data-index="1"]').getAttribute('aria-pressed'), 'true');
        console.log('PASS staging main arrow and caption update');

        await page.locator('.pmg-thumb[data-index="5"]').click();
        await page.waitForFunction(() => !!document.querySelector('.pmg-main-video'), { timeout: 15000 });
        await page.waitForFunction(() => {
          const v = document.querySelector('.pmg-main-video');
          return v && v.readyState >= 1;
        }, { timeout: 15000 });
        await page.waitForFunction(() => !document.querySelector('.pmg-outgoing-image, .pmg-outgoing-video'), { timeout: 10000 });
        const vstate = await page.evaluate(() => {
          const v = document.querySelector('.pmg-main-video');
          const layer = v.closest('.pmg-slide');
          return { controls: v.controls, paused: v.paused, fit: v.getAttribute('data-pmg-fit'), bg: layer.getAttribute('data-pmg-background'), duration: v.duration, caption: document.querySelector('.pmg-caption').textContent };
        });
        assert.equal(vstate.controls, true, 'video controls');
        assert.equal(vstate.paused, true, 'video should not autoplay');
        assert.equal(vstate.fit, 'contain', 'video fit');
        assert.equal(vstate.bg, 'black', 'video contain background');
        assert.equal(vstate.caption, 'Walkthrough video', 'video caption');
        assert.ok(vstate.duration > 0, 'video duration readable');
        await page.evaluate(() => { const v = document.querySelector('.pmg-main-video'); v.muted = true; return v.play(); });
        await page.waitForFunction(() => document.querySelector('.pmg-main-video').currentTime > 0.05, { timeout: 15000 });
        await page.screenshot({ path: path.join(output, 'staging-video.png') });
        console.log('PASS staging video slide metadata/controls/playback');
        await page.locator('.pmg-prev').click();
        await page.waitForFunction(() => !!document.querySelector('.pmg-main-image'), { timeout: 10000 });
        await page.waitForFunction(() => !document.querySelector('.pmg-main-video'), { timeout: 10000 });
        assert.equal(pageErrors.length, 0, `desktop interactions: ${pageErrors.join('; ')}`);
      }
      await context.close();
    }

    /* Anchor landing with overlay header */
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error.stack || error.message)));
      await page.goto(url + '#qa-gallery-anchor', { waitUntil: 'load', timeout: 90000 });
      await page.waitForSelector('.pmg.pmg-initialized', { timeout: 30000 });
      await page.waitForTimeout(4200);
      const anchorState = await page.evaluate(() => {
        const headerBottom = [...document.querySelectorAll('.ct-sticky-container > [data-sticky], header.ct-header [data-device] [data-row]')]
          .reduce((max, el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' ? Math.max(max, r.bottom) : max;
          }, 0);
        const target = document.getElementById('qa-gallery-anchor').getBoundingClientRect();
        const stage = document.querySelector('.pmg-stage').getBoundingClientRect();
        const strip = document.querySelector('.pmg-thumbnail-nav').getBoundingClientRect();
        return { headerBottom, targetTop: target.top, stageTop: stage.top, stripBottom: strip.bottom, scrollY, viewportH: innerHeight };
      });
      assert.ok(anchorState.stageTop >= anchorState.headerBottom + 18, `anchor: stage clears header ${JSON.stringify(anchorState)}`);
      assert.ok(anchorState.stripBottom <= anchorState.viewportH, `anchor: filmstrip in viewport ${JSON.stringify(anchorState)}`);
      assert.equal(errors.length, 0, `anchor page errors: ${errors.join('; ')}`);
      console.log('PASS staging anchor landing', JSON.stringify(anchorState));
      await context.close();
    }
    console.log('ALL STAGING PUBLIC CHECKS PASSED');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error('FAIL', error.stack || error.message); process.exit(1); });
