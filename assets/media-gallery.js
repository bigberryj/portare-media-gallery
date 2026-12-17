/* Plain browser JS for Portare Media Gallery. All slide data is server-sanitized JSON. */
(function () {
  'use strict';
  const instances = new Map();
  const blocked = new WeakSet();
  const number = (value, fallback, min, max) => {
    const n = Number(value);
    return value === undefined || value === null || value === '' || !Number.isFinite(n) ? fallback : Math.max(min, Math.min(max, n));
  };
  const isVideo = node => !!node && node.tagName === 'VIDEO';
  const releaseVideo = video => {
    if (!video) return;
    try { video.pause(); } catch (_) { /* ignore */ }
    try { video.removeAttribute('src'); video.load(); } catch (_) { /* ignore */ }
  };

  function initialize(root) {
    if (instances.has(root) || blocked.has(root)) return;
    const query = selector => root.querySelector(selector);
    const stage = query('.pmg-stage');
    const strip = query('.pmg-thumbnails');
    const dataNode = query('.pmg-data');
    if (!stage || !strip || !dataNode) return;
    let data;
    try { data = JSON.parse(dataNode.textContent); } catch (_) { return; }
    if (!Array.isArray(data.slides) || !data.slides.length) return;
    const slides = data.slides;
    const thumbs = Array.from(strip.querySelectorAll('.pmg-thumb'));
    const caption = query('[data-pmg-caption]');
    let layer = query('.pmg-slide');
    let media = layer ? layer.querySelector('.pmg-main-image, .pmg-main-video') : query('.pmg-main-image, .pmg-main-video');
    if (!media) return;
    const prev = query('.pmg-prev'), next = query('.pmg-next'), play = query('.pmg-play');
    const stripPrev = query('.pmg-strip-prev'), stripNext = query('.pmg-strip-next');
    const status = query('.pmg-status'), error = query('.pmg-error');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const interval = number(root.dataset.interval, 5000, 1000, 120000);
    const duration = number(root.dataset.duration, 250, 0, 3000);
    const transition = ['fade', 'slide', 'none'].includes(root.dataset.transition) ? root.dataset.transition : 'fade';
    root.style.setProperty('--pmg-duration', duration + 'ms');
    let index = Math.max(0, thumbs.findIndex(button => button.getAttribute('aria-pressed') === 'true'));
    if (index >= slides.length) index = 0;
    let requested = index, token = 0, timer = null, destroyed = false, pending = false;
    let playing = root.dataset.autoplay === '1' && !motion.matches && slides.length > 1;
    let hovered = root.matches(':hover'), focused = root.contains(document.activeElement);
    let pointer = null;
    const listeners = [], animations = new Set(), outgoing = new Set(), loads = new Set();

    function on(target, event, callback, options) {
      target.addEventListener(event, callback, options);
      listeners.push(() => target.removeEventListener(event, callback, options));
    }
    function clearTimer() { if (timer !== null) window.clearTimeout(timer); timer = null; }
    function schedule() {
      clearTimer();
      if (!root.isConnected && !destroyed) { destroy(); return; }
      if (!destroyed && playing && !hovered && !focused && !document.hidden && !pending) {
        timer = window.setTimeout(() => select(index + 1, false), interval);
      }
    }
    function updatePlay() {
      if (!play) return;
      play.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Resume slideshow');
      play.dataset.playing = String(playing);
      play.setAttribute('aria-pressed', String(playing));
      play.disabled = slides.length < 2;
    }
    function stop() { playing = false; updatePlay(); clearTimer(); }

    function frame(el, slide) {
      const fit = slide.fit === 'contain';
      if (fit) el.setAttribute('data-pmg-fit', 'contain');
      else el.removeAttribute('data-pmg-fit');
      if (isVideo(el)) return;
      el.style.setProperty('--pmg-x', number(slide.x, 50, 0, 100) + '%');
      el.style.setProperty('--pmg-y', number(slide.y, 50, 0, 100) + '%');
      const rawZoom = number(slide.zoom, 100, 1, 400);
      el.style.setProperty('--pmg-zoom', String(number(rawZoom > 4 ? rawZoom / 100 : rawZoom, 1, 1, 4)));
      el.style.removeProperty('object-position');
      el.style.removeProperty('transform');
    }

    function slideLayer(el, slide) {
      const content = el.parentElement && el.parentElement.tagName === 'PICTURE' ? el.parentElement : el;
      let target = content.parentElement;
      if (!target || !target.classList.contains('pmg-slide')) {
        target = document.createElement('div');
        target.className = 'pmg-slide';
        if (content.parentNode) content.parentNode.insertBefore(target, content);
        target.appendChild(content);
      }
      const mediaRoot = node => node.parentElement && node.parentElement.tagName === 'PICTURE' ? node.parentElement : node;
      const backdrops = Array.from(target.querySelectorAll('.pmg-fit-backdrop'));
      const backgroundStyle = ['white', 'black'].includes(slide.fit_background) ? slide.fit_background : 'blur';
      const video = isVideo(el);
      let background = backgroundStyle;
      if (video && background === 'blur') background = 'black';
      if (slide.fit === 'contain') target.dataset.pmgBackground = background;
      else target.removeAttribute('data-pmg-background');
      if (!video && slide.fit === 'contain' && backgroundStyle === 'blur') {
        let backdrop = backdrops.shift(), wrapper;
        if (backdrop) wrapper = mediaRoot(backdrop);
        else {
          wrapper = content.cloneNode(true);
          backdrop = wrapper.tagName === 'IMG' ? wrapper : wrapper.querySelector('img');
        }
        if (backdrop) {
          backdrop.className = 'pmg-fit-backdrop';
          ['id', 'style', 'data-pmg-fit', 'data-pmg-portrait', 'title', 'tabindex'].forEach(name => backdrop.removeAttribute(name));
          backdrop.alt = '';
          backdrop.setAttribute('aria-hidden', 'true');
          backdrop.setAttribute('role', 'presentation');
          backdrop.setAttribute('draggable', 'false');
          backdrop.setAttribute('fetchpriority', 'low');
          if (wrapper !== backdrop) { wrapper.removeAttribute('id'); wrapper.setAttribute('aria-hidden', 'true'); }
          target.insertBefore(wrapper, content);
        }
      }
      backdrops.forEach(node => mediaRoot(node).remove());
      return target;
    }

    function preloadSlide(slide) {
      return new Promise((resolve, reject) => {
        let settled = false;
        let cleanup = () => {};
        let abort = () => {};
        let cancel = () => finish(new Error('cancelled'));
        const timeout = window.setTimeout(() => { finish(new Error('timeout')); abort(); }, 15000);
        function finish(reason, value) {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          loads.delete(cancel);
          cleanup();
          if (reason) reject(reason); else resolve(value);
        }
        if (typeof slide.src !== 'string' || !slide.src) { finish(new Error('missing source')); return; }
        if (slide.type === 'video') {
          const video = document.createElement('video');
          video.className = 'pmg-main-video';
          video.controls = true;
          video.playsInline = true;
          video.preload = 'metadata';
          if (slide.poster) video.poster = slide.poster;
          video.width = number(slide.width, 1280, 1, 30000);
          video.height = number(slide.height, 720, 1, 30000);
          cleanup = () => { video.onloadedmetadata = video.oncanplay = video.onerror = null; };
          abort = () => releaseVideo(video);
          cancel = () => { finish(new Error('cancelled')); abort(); };
          loads.add(cancel);
          const done = () => finish(null, video);
          video.onloadedmetadata = done;
          video.oncanplay = done;
          video.onerror = () => finish(new Error('video error'));
          video.src = slide.src;
          video.load();
          return;
        }
        const img = new Image();
        cleanup = () => { img.onload = img.onerror = null; };
        cancel = () => { finish(new Error('cancelled')); abort(); };
        loads.add(cancel);
        img.onload = () => img.naturalWidth ? finish(null, img) : finish(new Error('empty image'));
        img.onerror = () => finish(new Error('image error'));
        img.alt = typeof slide.alt === 'string' ? slide.alt : '';
        img.decoding = 'async';
        if (slide.sizes) img.sizes = slide.sizes;
        if (slide.srcset) img.srcset = slide.srcset;
        img.src = slide.src;
        if (img.complete && img.naturalWidth) finish(null, img);
      });
    }

    function animate(element, frames, after) {
      if (motion.matches || duration === 0 || typeof element.animate !== 'function') { if (after) after(); return; }
      const animation = element.animate(frames, { duration, easing: 'ease-out' });
      animations.add(animation);
      animation.finished.catch(() => {}).then(() => { animations.delete(animation); if (after) after(); });
    }
    function cleanAnimations() {
      animations.forEach(animation => animation.cancel());
      animations.clear();
      outgoing.forEach(node => node.remove());
      outgoing.clear();
    }
    function reveal(button) {
      if (!button) return;
      const bounds = strip.getBoundingClientRect(), item = button.getBoundingClientRect();
      const delta = item.left < bounds.left ? item.left - bounds.left : item.right > bounds.right ? item.right - bounds.right : 0;
      if (delta) strip.scrollBy({ left: delta, behavior: 'auto' });
    }
    function mark() {
      thumbs.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.index) === index)));
      reveal(thumbs.find(button => Number(button.dataset.index) === index));
    }
    function updateStripArrows() {
      const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
      const offset = Math.abs(strip.scrollLeft);
      if (stripPrev) { stripPrev.hidden = max <= 2; stripPrev.disabled = offset <= 2; }
      if (stripNext) { stripNext.hidden = max <= 2; stripNext.disabled = offset >= max - 2; }
    }
    function scrollStrip(direction) {
      const rtl = window.getComputedStyle(strip).direction === 'rtl';
      strip.scrollBy({ left: direction * (rtl ? -1 : 1) * Math.max(44, strip.clientWidth * .8), behavior: motion.matches ? 'auto' : 'smooth' });
      updateStripArrows();
    }
    function updateCaption(slide, animateText) {
      if (!caption) return;
      const text = typeof slide.caption === 'string' ? slide.caption : '';
      const show = root.dataset.captions !== '0' && text.trim() !== '';
      caption.textContent = show ? text : '';
      caption.hidden = !show;
      if (show && animateText && root.dataset.textFade !== '0') animate(caption, [{ opacity: 0 }, { opacity: 1 }]);
    }
    function mediaLabel(slide) { return slide.type === 'video' ? 'Video' : 'Image'; }

    async function select(target, manual) {
      if (destroyed) return;
      if (manual) stop();
      requested = (target % slides.length + slides.length) % slides.length;
      const selected = requested, myToken = ++token;
      pending = false;
      clearTimer();
      loads.forEach(cancel => cancel());
      if (selected === index) { root.removeAttribute('aria-busy'); schedule(); return; }
      pending = true;
      root.setAttribute('aria-busy', 'true');
      try {
        const slide = slides[selected];
        if (!slide || typeof slide.src !== 'string' || !slide.src) throw new Error('missing source');
        const replacement = await preloadSlide(slide);
        if (destroyed || myToken !== token) {
          if (isVideo(replacement)) releaseVideo(replacement);
          return;
        }
        cleanAnimations();
        replacement.className = isVideo(replacement) ? 'pmg-main-video' : 'pmg-main-image';
        frame(replacement, slide);
        if (!isVideo(replacement)) {
          replacement.width = number(slide.width, replacement.naturalWidth, 1, 30000);
          replacement.height = number(slide.height, replacement.naturalHeight || 1, 1, 30000);
        }
        const replacementLayer = slideLayer(replacement, slide);
        const oldLayer = layer, old = media;
        if (isVideo(old)) releaseVideo(old);
        old.classList.replace(isVideo(old) ? 'pmg-main-video' : 'pmg-main-image', isVideo(old) ? 'pmg-outgoing-video' : 'pmg-outgoing-image');
        old.setAttribute('aria-hidden', 'true');
        outgoing.add(oldLayer);
        stage.appendChild(replacementLayer);
        media = replacement;
        layer = replacementLayer;
        const removeOld = () => { oldLayer.remove(); outgoing.delete(oldLayer); };
        if (transition === 'none') removeOld();
        else animate(layer, transition === 'slide' ? [{ opacity: 0, translate: '18px 0' }, { opacity: 1, translate: '0 0' }] : [{ opacity: 0 }, { opacity: 1 }], removeOld);
        updateCaption(slide, true);
        index = selected;
        mark();
        if (error) { error.hidden = true; error.textContent = ''; }
        if (status && manual) status.textContent = mediaLabel(slide) + ' ' + (index + 1) + ' of ' + slides.length;
      } catch (_) {
        if (destroyed || myToken !== token) return;
        requested = index;
        if (error) {
          error.textContent = 'This item could not be loaded. The previous item is still shown. Choose another item or try again.';
          error.hidden = false;
        }
      } finally {
        if (!destroyed && myToken === token) { pending = false; root.removeAttribute('aria-busy'); schedule(); }
      }
    }

    thumbs.forEach(button => on(button, 'click', () => select(Number(button.dataset.index), true)));
    on(strip, 'keydown', event => {
      const button = event.target.closest('.pmg-thumb');
      if (!button || !strip.contains(button)) return;
      let target = Number(button.dataset.index);
      if (event.key === 'ArrowRight') target++;
      else if (event.key === 'ArrowLeft') target--;
      else if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = slides.length - 1;
      else return;
      event.preventDefault();
      target = (target + slides.length) % slides.length;
      const dest = thumbs.find(item => Number(item.dataset.index) === target);
      if (dest) dest.focus({ preventScroll: true });
      reveal(dest);
      select(target, true);
    });
    if (prev) { prev.disabled = slides.length < 2; on(prev, 'click', () => select(requested - 1, true)); }
    if (next) { next.disabled = slides.length < 2; on(next, 'click', () => select(requested + 1, true)); }
    if (stripPrev) on(stripPrev, 'click', () => scrollStrip(-1));
    if (stripNext) on(stripNext, 'click', () => scrollStrip(1));
    on(strip, 'scroll', updateStripArrows, { passive: true });
    let stripObserver = null;
    if (typeof ResizeObserver === 'function') { stripObserver = new ResizeObserver(updateStripArrows); stripObserver.observe(strip); }
    else on(window, 'resize', updateStripArrows);
    if (play) on(play, 'click', () => { playing = !playing && slides.length > 1; updatePlay(); schedule(); });
    on(stage, 'play', event => { if (isVideo(event.target)) clearTimer(); }, true);
    on(stage, 'pause', event => { if (isVideo(event.target)) schedule(); }, true);
    on(stage, 'ended', event => { if (isVideo(event.target)) schedule(); }, true);
    on(root, 'mouseenter', () => { hovered = true; schedule(); });
    on(root, 'mouseleave', () => { hovered = false; schedule(); });
    on(root, 'focusin', () => { focused = true; schedule(); });
    on(root, 'focusout', event => { focused = root.contains(event.relatedTarget); schedule(); });
    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        const video = stage.querySelector('video');
        if (video && !video.paused) { try { video.pause(); } catch (_) { /* ignore */ } }
      }
      schedule();
    });
    on(motion, 'change', () => { if (motion.matches) { stop(); cleanAnimations(); } });
    on(stage, 'pointerdown', event => {
      if (event.isPrimary === false) return;
      if (event.target && event.target.closest && event.target.closest('video, button, a, input')) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    on(stage, 'pointerup', event => {
      if (!pointer || event.pointerId !== pointer.id) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) select(requested + (dx < 0 ? 1 : -1), true);
    });
    on(stage, 'pointercancel', () => { pointer = null; });
    on(stage, 'dragstart', event => event.preventDefault());

    function destroy() {
      destroyed = true;
      token++;
      clearTimer();
      loads.forEach(cancel => cancel());
      cleanAnimations();
      const video = stage.querySelector('video');
      if (video) releaseVideo(video);
      listeners.forEach(remove => remove());
      if (stripObserver) stripObserver.disconnect();
      root.classList.remove('pmg-initialized');
      root.removeAttribute('aria-busy');
      instances.delete(root);
    }

    instances.set(root, { destroy });
    frame(media, slides[index]);
    layer = slideLayer(media, slides[index]);
    updateCaption(slides[index], false);
    root.classList.add('pmg-initialized');
    updatePlay();
    mark();
    updateStripArrows();
    schedule();
  }

  function scan(scope) {
    if (scope.matches && scope.matches('.pmg[data-pmg]')) initialize(scope);
    if (scope.querySelectorAll) scope.querySelectorAll('.pmg[data-pmg]').forEach(initialize);
  }
  function start() {
    scan(document);
    // Brizy inserts markup lazily. Bound observation, scan added subtrees only.
    const observer = new MutationObserver(records => {
      records.forEach(record => {
        record.addedNodes.forEach(node => { if (node.nodeType === 1) scan(node); });
        const root = record.target.closest && record.target.closest('.pmg[data-pmg]');
        if (root) initialize(root);
      });
      instances.forEach((instance, root) => { if (!root.isConnected) instance.destroy(); });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 60000);
    onPageHide();
  }
  function onPageHide() {
    window.addEventListener('pagehide', () => instances.forEach(instance => instance.destroy()), { once: true });
    window.addEventListener('pageshow', event => { if (event.persisted) scan(document); });
  }
  window.PortareMediaGallery = {
    init: scope => {
      scope = scope || document;
      if (scope.matches && scope.matches('.pmg[data-pmg]')) blocked.delete(scope);
      if (scope.querySelectorAll) scope.querySelectorAll('.pmg[data-pmg]').forEach(root => blocked.delete(root));
      scan(scope);
    },
    destroy: root => { blocked.add(root); const instance = instances.get(root); if (instance) instance.destroy(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}());
