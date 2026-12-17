/* Gallery editor only; removal never deletes Media Library attachments. */
(function ($) {
  'use strict';
  $(function () {
    var $panel = $('#pmg_gallery_items');
    if (!$panel.length) return;
    var $list = $panel.find('.pmg-admin-rows');
    var $status = $panel.find('.pmg-admin-status');
    var MAX_ITEMS = 60;
    var serial = 1000;

    function say(message) { $status.text(message || ''); }

    $(document).on('click', '#pmg_shortcode', function () { this.select(); });
    $(document).on('click', '.pmg-copy-shortcode', async function () {
      var input = document.getElementById('pmg_shortcode');
      var $copyStatus = $(this).closest('.pmg-shortcode-box').find('.pmg-copy-status');
      if (!input) return;
      this.disabled = true;
      try {
        var copied = false;
        if (navigator.clipboard && window.isSecureContext) {
          try { await navigator.clipboard.writeText(input.value); copied = true; } catch (_) { /* Try selection-based copy below. */ }
        }
        if (!copied) {
          input.focus();
          input.select();
          copied = document.execCommand('copy');
        }
        if (!copied) throw new Error('Clipboard unavailable');
        $copyStatus.text('Shortcode copied.');
      } catch (_) {
        input.focus();
        input.select();
        $copyStatus.text('Could not copy automatically. The shortcode is selected; press Ctrl+C (Windows/Linux) or Command+C (Mac) to copy.');
      } finally {
        this.disabled = false;
      }
    });

    function refresh() {
      $list.children().each(function (index) {
        var $row = $(this);
        $row.find('[name]').each(function () {
          this.name = this.name.replace(/pmg_items\[[^\]]+\]/, 'pmg_items[' + index + ']');
        });
        var id = 'pmg_caption_' + index;
        $row.find('.pmg-caption').attr('id', id).prev('label').attr('for', id);
        $row.find('.pmg-up').prop('disabled', index === 0);
        $row.find('.pmg-down').prop('disabled', index === $list.children().length - 1);
      });
    }

    function safePreviewUrl(url) {
      return typeof url === 'string' && /^(https?:\/\/|\/)/i.test(url);
    }

    function appendItem(item) {
      var template = document.getElementById('pmg-row-template');
      if (!template) return;
      var html = template.innerHTML.replace(/__INDEX__/g, 'new_' + (++serial));
      var $row = $(html);
      var id = parseInt(item.id, 10);
      if (!id) return;
      $row.attr('data-id', id);
      $row.find('.pmg-media-id').val(id);
      var kind = item.type === 'video' ? 'Video' : 'Image';
      $row.find('.pmg-media-label').text(kind + ' #' + id);
      var $preview = $row.find('.pmg-preview').empty();
      if (kind === 'Video') {
        $('<span class="pmg-preview-video" aria-hidden="true">▶</span>').appendTo($preview);
      } else {
        var url = item.sizes && item.sizes.thumbnail ? item.sizes.thumbnail.url : item.url;
        if (safePreviewUrl(url)) {
          $('<img>', { src: url, alt: item.alt || '' }).appendTo($preview);
        }
      }
      $list.append($row);
    }

    $list.sortable({
      handle: '.pmg-drag',
      stop: function () { refresh(); }
    });
    refresh();

    $panel.on('click', '.pmg-up, .pmg-down', function () {
      var $row = $(this).closest('.pmg-admin-row');
      if ($(this).hasClass('pmg-up')) $row.insertBefore($row.prev());
      else $row.insertAfter($row.next());
      refresh();
    });

    $panel.on('click', '.pmg-remove', function () {
      $(this).closest('.pmg-admin-row').remove();
      refresh();
      say('Item removed from this gallery. The Media Library file was not deleted.');
    });

    $panel.on('click', '.pmg-add-media', function () {
      if (!window.wp || !wp.media) {
        say('Media Library is unavailable on this screen. Reload and try again.');
        return;
      }
      var frame = wp.media({
        title: 'Add images and videos',
        button: { text: 'Add to gallery' },
        library: { type: ['image', 'video'] },
        multiple: true
      });
      frame.on('select', function () {
        var used = {};
        $list.children().each(function () { used[String($(this).find('.pmg-media-id').val())] = true; });
        var added = 0;
        var skipped = 0;
        var selection = frame.state().get('selection');
        selection.each(function (model) {
          var item = model.toJSON();
          var id = String(item.id);
          var isVideo = item.type === 'video' || (typeof item.mime === 'string' && item.mime.indexOf('video/') === 0);
          var isImage = item.type === 'image' || (typeof item.mime === 'string' && item.mime.indexOf('image/') === 0);
          if (used[id] || (!isVideo && !isImage)) { skipped++; return; }
          if ($list.children().length >= MAX_ITEMS) { skipped++; return; }
          used[id] = true;
          appendItem({ id: item.id, type: isVideo ? 'video' : 'image', url: item.url, sizes: item.sizes, alt: item.alt });
          added++;
        });
        refresh();
        var message = added ? added + (added === 1 ? ' item added.' : ' items added.') : '';
        if (skipped) message += (message ? ' ' : '') + skipped + ' skipped (duplicates, unsupported files, or the 60-item limit).';
        say(message);
      });
      frame.open();
    });
  });
})(jQuery);
