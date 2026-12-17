/* Portare Media Gallery viewport fitting.
 *
 * Scales ONLY the gallery media block (selected item + filmstrip) so the
 * whole visual area fits in the space below the site header. The header
 * height is measured from the live rendered theme (Blocksy on Portare) rather
 * than guessed, so the same rule works on desktop, on phones and after a
 * rotation. Every sizing measurement is document-relative, so ordinary
 * scrolling never resizes the gallery.
 */
(() => {
  'use strict';

  const GAP = 20;            // clearance under the header and above the block
  const MIN_THUMB = 44;      // keep the published 44px tap target
  const MAX_STEPS = 12;      // bounded width search

  const roots = new Set();
  const state = new WeakMap();
  let frame = 0;

  /**
   * Height of the header that overlays the content, measured from the header
   * rows' static layout bands so stacked rows (Blocksy phone logo row + menu
   * row) are counted once each and sticky transforms do not change the value.
   */
  function stickyHeaderHeight() {
    const selector = '.ct-sticky-container > [data-sticky], header.ct-header [data-device] [data-row]';
    const bands = [];
    const layoutTop = el => {
      let top = 0;
      let node = el;
      while (node && node !== document.body && node !== document.documentElement) {
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      return top;
    };
    document.querySelectorAll(selector).forEach(el => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return;
      const top = (!el.offsetParent && style.position === 'fixed') ? rect.top + window.scrollY : layoutTop(el);
      bands.push([top, top + rect.height]);
    });
    if (!bands.length) return 0;
    bands.sort((a, b) => a[0] - b[0]);
    let total = 0;
    let start = bands[0][0];
    let end = bands[0][1];
    for (let i = 1; i < bands.length; i++) {
      const top = bands[i][0];
      const bottom = bands[i][1];
      if (top > end + 1) {
        total += end - start;
        start = top;
        end = bottom;
      } else {
        end = Math.max(end, bottom);
      }
    }
    total += end - start;
    return Math.ceil(total);
  }

  function fragmentTarget() {
    if (!window.location.hash) return null;
    try {
      return document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    } catch (_) {
      return null;
    }
  }

  function linkedGallery(target) {
    if (!target) return null;
    return target.closest('.pmg[data-pmg]') || target.querySelector('.pmg[data-pmg]');
  }

  function headerBottom() {
    return Array.from(document.querySelectorAll(
      '.ct-sticky-container > [data-sticky], header.ct-header [data-device] [data-row]'
    )).reduce((bottom, element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden'
        ? Math.max(bottom, rect.bottom) : bottom;
    }, 0);
  }

  /**
   * Landing correction for #link anchors that host a gallery but are not on
   * the site's shared anchor allowlist. Mirrors the shared correction's
   * offset, guards and settle timing, and yields on manual scrolling.
   */
  const landing = { pending: false, timers: [] };
  let landingCorrecting = false;

  function correctLanding() {
    if (!landing.pending || landingCorrecting) return;
    const target = fragmentTarget();
    if (!target || !linkedGallery(target)) return;
    const top = target.getBoundingClientRect().top;
    const offset = Math.ceil(headerBottom()) + GAP;
    if (Math.abs(top - offset) <= 2) return;
    if (top > offset + 250) return;
    if (top < -Math.max(400, viewportHeight() / 2)) return;
    const destination = window.scrollY + top - offset;
    let targetY = destination;
    if (destination < 0) {
      const main = document.getElementById('main');
      if (!main || !main.contains(target)) return;
      const padding = parseFloat(getComputedStyle(main).paddingTop) || 0;
      const missing = Math.ceil(-destination);
      if (!main.dataset.pmgLandingPad) {
        main.style.paddingTop = `${padding + missing}px`;
        main.dataset.pmgLandingPad = '1';
      }
      targetY = window.scrollY + target.getBoundingClientRect().top - offset;
    }
    landingCorrecting = true;
    window.scrollTo({ top: targetY, behavior: 'instant' });
    schedule();
    window.requestAnimationFrame(() => { landingCorrecting = false; });
  }

  function scheduleLanding() {
    landing.timers.forEach(window.clearTimeout);
    landing.timers = [];
    landing.pending = true;
    landing.timers.push(window.setTimeout(correctLanding, 2400));
    landing.timers.push(window.setTimeout(correctLanding, 3500));
    landing.timers.push(window.setTimeout(() => { landing.pending = false; }, 3800));
  }

  function cancelLanding() {
    landing.pending = false;
    landing.timers.forEach(window.clearTimeout);
    landing.timers = [];
  }

  function viewportHeight() {
    return window.visualViewport ? window.visualViewport.height : window.innerHeight;
  }

  /**
   * Narrowest media width that still keeps four filmstrip thumbnails at the
   * published 44px tap target. Derived from live gap and padding.
   */
  function minimumMediaWidth(root) {
    const strip = root.querySelector('.pmg-thumbnails');
    if (!strip) return MIN_THUMB * 4;
    const style = getComputedStyle(strip);
    const gap = parseFloat(style.columnGap || style.gap);
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    return Math.ceil(MIN_THUMB * 4 + (Number.isFinite(gap) ? gap : 0) * 3 + padding);
  }

  function fit() {
    frame = 0;
    const height = viewportHeight();
    const reserve = stickyHeaderHeight();
    const target = fragmentTarget();
    const linked = linkedGallery(target);

    if (target && linked) {
      target.style.setProperty('--pmg-anchor-offset', `${reserve + GAP}px`);
      target.style.scrollMarginTop = `${reserve + GAP}px`;
    }

    roots.forEach(root => {
      if (!root.isConnected) {
        roots.delete(root);
        return;
      }
      const stage = root.querySelector('.pmg-stage');
      const strip = root.querySelector('.pmg-thumbnail-nav');
      if (!stage || !strip) return;

      // If an overlay header covers the top of a shortcode-hosted gallery
      // (for example a plain page whose content starts at y=0 under a
      // transparent Blocksy header), give this gallery enough top clearance
      // to start below the header. Never touch pages without an overlay
      // header or galleries already below it.
      const applied = parseFloat(root.style.getPropertyValue('--pmg-header-clearance')) || 0;
      const naturalRootTop = root.getBoundingClientRect().top + window.scrollY - applied;
      const clearance = reserve > 0 && naturalRootTop < reserve + GAP
        ? Math.ceil(reserve + GAP - naturalRootTop) : 0;
      if (clearance > 0) {
        if (Math.abs(clearance - applied) > 1) root.style.setProperty('--pmg-header-clearance', `${clearance}px`);
      } else if (applied > 0) {
        root.style.removeProperty('--pmg-header-clearance');
      }

      const stageTop = stage.getBoundingClientRect().top + window.scrollY;
      const reference = linked === root && target ? target : root;
      const referenceTop = reference.getBoundingClientRect().top + window.scrollY;
      const distance = Math.max(0, stageTop - referenceTop);

      const budget = Math.max(1, height - reserve - GAP * 2 - distance);
      const visualHeight = () => strip.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;

      const apply = width => {
        if (width === null) root.style.removeProperty('--pmg-visual-width');
        else root.style.setProperty('--pmg-visual-width', `${Math.floor(width)}px`);
      };

      const previous = state.get(root);
      if (previous && Math.abs(previous.budget - budget) <= 4
        && Math.abs(previous.reserve - reserve) <= 4
        && visualHeight() <= budget) {
        root.dataset.pmgViewport = 'ready';
        return;
      }

      apply(null);
      const natural = stage.getBoundingClientRect().width;
      const naturalHeight = visualHeight();

      let cap = null;
      if (naturalHeight > budget) {
        const minimum = minimumMediaWidth(root);
        if (natural > minimum) {
          let low = minimum;
          let high = natural;
          for (let step = 0; step < MAX_STEPS; step++) {
            const mid = (low + high) / 2;
            apply(mid);
            if (visualHeight() <= budget) low = mid; else high = mid;
          }
          cap = low;
        } else {
          cap = minimum;
        }
      }
      apply(cap);

      state.set(root, { budget, reserve, natural });
      root.dataset.pmgViewport = 'ready';
    });
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(fit);
  }

  function scan() {
    document.querySelectorAll('.pmg[data-pmg]').forEach(root => {
      if (roots.has(root)) return;
      roots.add(root);
      root.addEventListener('load', schedule, true);
    });
    schedule();
  }

  function start() {
    scan();
    const observer = new MutationObserver(records => {
      const added = records.some(record => [...record.addedNodes].some(node => (
        node.nodeType === 1 && (node.matches('.pmg[data-pmg]') || node.querySelector('.pmg[data-pmg]'))
      )));
      if (added) scan();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 60000);

    if (typeof ResizeObserver === 'function') {
      const headerObserver = new ResizeObserver(schedule);
      document.querySelectorAll('header.ct-header, .ct-sticky-container').forEach(el => headerObserver.observe(el));
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
    schedule();
  }

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  window.addEventListener('hashchange', () => { schedule(); scheduleLanding(); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule, { passive: true });
  }
  window.addEventListener('load', () => { scan(); scheduleLanding(); }, { once: true });

  ['wheel', 'touchmove'].forEach(event => {
    window.addEventListener(event, cancelLanding, { passive: true });
  });
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
      cancelLanding();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { start(); scheduleLanding(); }, { once: true });
  } else {
    start();
    scheduleLanding();
  }
})();
