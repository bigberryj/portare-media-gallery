<?php
defined('ABSPATH') || exit;

/**
 * Core model, sanitizers, shortcode and renderer for Portare Media Gallery.
 * Kept free of WooCommerce dependencies so it works on any page.
 */
class PMG {
    /** Maximum stored media items per gallery. */
    const MAX_ITEMS = 60;

    public static function init() {
        add_shortcode('portare_media_gallery', array(__CLASS__, 'shortcode'));
        add_action('wp_enqueue_scripts', array(__CLASS__, 'register_assets'));
    }

    public static function register_post_type() {
        register_post_type('pmg_gallery', array(
            'labels' => array(
                'name' => 'Media Galleries',
                'singular_name' => 'Media Gallery',
                'menu_name' => 'Media Galleries',
                'add_new_item' => 'Add New Gallery',
                'edit_item' => 'Edit Gallery',
                'new_item' => 'New Media Gallery',
                'view_item' => 'View Media Gallery',
                'search_items' => 'Search Media Galleries',
                'not_found' => 'No galleries found.',
                'not_found_in_trash' => 'No galleries found in Trash.',
            ),
            'public' => false,
            'show_ui' => true,
            'show_in_menu' => true,
            'menu_position' => 26,
            'menu_icon' => 'dashicons-format-gallery',
            'supports' => array('title'),
            'capability_type' => 'post',
            'map_meta_cap' => true,
            'show_in_rest' => false,
            'publicly_queryable' => false,
            'exclude_from_search' => true,
            'has_archive' => false,
            'rewrite' => false,
            'query_var' => false,
        ));
    }

    public static function config_defaults() {
        return array(
            'autoplay' => 0,
            'interval' => 5,
            'main_arrows' => 1,
            'thumb_arrows' => 1,
            'captions' => 1,
        );
    }

    public static function fonts() {
        return array(
            'inherit' => 'inherit',
            'system' => 'system-ui, -apple-system, sans-serif',
            'sans' => 'Arial, Helvetica, sans-serif',
            'serif' => 'Georgia, Times, serif',
        );
    }

    public static function setting_specs() {
        return array(
            'font' => array('select', 'inherit', self::fonts()),
            'radius' => array('number', 24, 0, 100),
            'thumb_radius' => array('number', 8, 0, 50),
            'thumb_gap' => array('number', 20, 0, 60),
            'text_size' => array('number', 16, 10, 48),
            'line_height' => array('number', 1.35, 1, 3),
            'caption_color' => array('color', '#ffffff'),
            'caption_bg' => array('color', '#000000'),
            'caption_left' => array('number', 8, 0, 40),
            'caption_top' => array('number', 10, 0, 40),
            'caption_max_width' => array('number', 60, 20, 100),
            'accent' => array('color', '#7eaf80'),
            'transition' => array('select', 'fade', array('fade' => 'Fade', 'slide' => 'Slide', 'none' => 'None')),
            'duration' => array('number', 250, 0, 2000),
            'load_effect' => array('select', 'none', array('none' => 'None', 'fade' => 'Fade', 'rise' => 'Rise')),
            'ratio' => array('number', 1.64, 0.5, 3),
            'text_fade' => array('bool', 1),
        );
    }

    public static function flag($value) {
        return in_array($value, array(1, '1', true), true) ? 1 : 0;
    }

    public static function choice($value, $choices, $default) {
        return is_string($value) && in_array($value, $choices, true) ? $value : $default;
    }

    public static function number($value, $default, $min, $max) {
        if (!is_scalar($value) || !is_numeric($value) || !is_finite((float) $value)) {
            return $default;
        }
        return max($min, min($max, (float) $value));
    }

    public static function id($value) {
        if (!is_int($value) && !is_string($value)) {
            return 0;
        }
        $s = (string) $value;
        if (!preg_match('/^[1-9][0-9]*$/D', $s)
            || strlen($s) > strlen((string) PHP_INT_MAX)
            || (strlen($s) === strlen((string) PHP_INT_MAX) && strcmp($s, (string) PHP_INT_MAX) > 0)) {
            return 0;
        }
        return (int) $s;
    }

    public static function sanitize_config($raw) {
        $raw = is_array($raw) ? $raw : array();
        $out = self::config_defaults();
        foreach (array('autoplay', 'main_arrows', 'thumb_arrows', 'captions') as $key) {
            if (array_key_exists($key, $raw)) {
                $out[$key] = self::flag($raw[$key]);
            }
        }
        $out['interval'] = self::number($raw['interval'] ?? null, 5, 1, 120);
        return $out;
    }

    public static function sanitize_settings($raw) {
        $raw = is_array($raw) ? $raw : array();
        $out = array();
        foreach (self::setting_specs() as $key => $spec) {
            $v = $raw[$key] ?? $spec[1];
            if ($spec[0] === 'number') {
                $v = self::number($v, $spec[1], $spec[2], $spec[3]);
            } elseif ($spec[0] === 'select') {
                $v = self::choice($v, array_keys($spec[2]), $spec[1]);
            } elseif ($spec[0] === 'bool') {
                $v = self::flag($v);
            } else {
                $v = is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/D', $v) ? strtolower($v) : $spec[1];
            }
            $out[$key] = $v;
        }
        return $out;
    }

    public static function caption($value) {
        if (!is_string($value)) {
            return '';
        }
        $text = function_exists('sanitize_textarea_field') ? sanitize_textarea_field($value) : wp_strip_all_tags($value);
        $text = trim((string) $text);
        if (function_exists('mb_substr')) {
            return mb_substr($text, 0, 500);
        }
        return substr($text, 0, 500);
    }

    public static function is_video($id) {
        $mime = get_post_mime_type($id);
        return is_string($mime) && strpos($mime, 'video/') === 0;
    }

    /** Returns 'image', 'video' or '' when the attachment is unusable. */
    public static function media_kind($id) {
        if (!$id || get_post_type($id) !== 'attachment') {
            return '';
        }
        if (wp_attachment_is_image($id)) {
            return 'image';
        }
        if (self::is_video($id)) {
            return 'video';
        }
        return '';
    }

    public static function sanitize_items($raw) {
        if (!is_array($raw)) {
            return array();
        }
        $out = array();
        $seen = array();
        foreach (array_slice($raw, 0, self::MAX_ITEMS) as $row) {
            if (!is_array($row)) {
                continue;
            }
            $id = self::id($row['id'] ?? null);
            if (!$id || isset($seen[$id]) || self::media_kind($id) === '') {
                continue;
            }
            $seen[$id] = true;
            $out[] = array(
                'id' => $id,
                'caption' => self::caption($row['caption'] ?? ''),
                'x' => self::number($row['x'] ?? null, 50, 0, 100),
                'y' => self::number($row['y'] ?? null, 50, 0, 100),
                'zoom' => self::number($row['zoom'] ?? null, 100, 100, 200),
                'fit' => self::choice($row['fit'] ?? null, array('cover', 'contain'), 'cover'),
                'fit_background' => self::choice($row['fit_background'] ?? null, array('blur', 'white', 'black'), 'blur'),
            );
        }
        return $out;
    }

    public static function config($id) {
        return self::sanitize_config(get_post_meta($id, '_pmg_config', true));
    }

    public static function items($id) {
        return self::sanitize_items(get_post_meta($id, '_pmg_items', true));
    }

    public static function public_gallery($id) {
        $id = self::id($id);
        if (!$id || get_post_type($id) !== 'pmg_gallery' || get_post_status($id) !== 'publish' || post_password_required($id)) {
            return false;
        }
        return get_post($id);
    }

    /** Plain public URL for use inside the JSON payload. */
    private static function public_url($url) {
        return is_string($url) ? $url : '';
    }

    /** Builds the JS slide payload from stored items. Invalid media is skipped. */
    public static function slides($id) {
        $slides = array();
        foreach (self::items($id) as $row) {
            $kind = self::media_kind($row['id']);
            if ($kind === 'image') {
                $img = wp_get_attachment_image_src($row['id'], 'full');
                if (!$img) {
                    continue;
                }
                $alt = get_post_meta($row['id'], '_wp_attachment_image_alt', true);
                $slides[] = array(
                    'type' => 'image',
                    'id' => $row['id'],
                    'src' => self::public_url($img[0]),
                    'width' => (int) $img[1],
                    'height' => (int) $img[2],
                    'srcset' => (string) (wp_get_attachment_image_srcset($row['id'], 'full') ?: ''),
                    'sizes' => (string) (wp_get_attachment_image_sizes($row['id'], 'full') ?: ''),
                    'alt' => is_string($alt) ? $alt : '',
                    'poster' => '',
                    'caption' => $row['caption'],
                    'x' => $row['x'],
                    'y' => $row['y'],
                    'zoom' => $row['zoom'],
                    'fit' => $row['fit'],
                    'fit_background' => $row['fit_background'],
                );
            } elseif ($kind === 'video') {
                $url = wp_get_attachment_url($row['id']);
                if (!$url) {
                    continue;
                }
                $meta = wp_get_attachment_metadata($row['id']);
                $width = is_array($meta) && !empty($meta['width']) ? (int) $meta['width'] : 1280;
                $height = is_array($meta) && !empty($meta['height']) ? (int) $meta['height'] : 720;
                $slides[] = array(
                    'type' => 'video',
                    'id' => $row['id'],
                    'src' => self::public_url($url),
                    'width' => $width,
                    'height' => $height,
                    'srcset' => '',
                    'sizes' => '',
                    'alt' => '',
                    'poster' => '',
                    'caption' => $row['caption'],
                    'x' => 50,
                    'y' => 50,
                    'zoom' => 100,
                    'fit' => $row['fit'],
                    'fit_background' => $row['fit_background'],
                );
            }
        }
        return $slides;
    }

    public static function register_assets() {
        if (!wp_style_is('pmg-gallery', 'registered')) {
            wp_register_style('pmg-gallery', plugins_url('assets/media-gallery.css', PMG_PLUGIN_FILE), array(), PMG_VERSION);
        }
        if (!wp_script_is('pmg-viewport', 'registered')) {
            wp_register_script('pmg-viewport', plugins_url('assets/viewport.js', PMG_PLUGIN_FILE), array(), PMG_VERSION, true);
        }
        if (!wp_script_is('pmg-gallery', 'registered')) {
            wp_register_script('pmg-gallery', plugins_url('assets/media-gallery.js', PMG_PLUGIN_FILE), array('pmg-viewport'), PMG_VERSION, true);
        }
        // Shortcodes and builder modules can render after wp_head; keep this
        // small, root-scoped stylesheet available on every frontend page.
        wp_enqueue_style('pmg-gallery');
    }

    public static function shortcode($atts = array()) {
        $atts = is_array($atts) ? $atts : array();
        $id = self::id($atts['id'] ?? 0);
        if (!$id) {
            return '';
        }
        return self::render($id);
    }

    public static function icon($name) {
        $paths = array(
            'left' => '<path d="M14 5l-7 7 7 7"/>',
            'right' => '<path d="M10 5l7 7-7 7"/>',
            'pause' => '<path d="M8 5v14M16 5v14"/>',
            'play' => '<path d="M8 5l11 7-11 7z"/>',
        );
        if (!isset($paths[$name])) {
            return '';
        }
        return '<svg class="pmg-icon-' . $name . '" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' . $paths[$name] . '</svg>';
    }

    private static function fit_backdrop($slide) {
        return '<img class="pmg-fit-backdrop" src="' . esc_url($slide['src']) . '" srcset="' . esc_attr($slide['srcset']) . '" sizes="' . esc_attr($slide['sizes']) . '" width="' . esc_attr($slide['width']) . '" height="' . esc_attr($slide['height']) . '" alt="" aria-hidden="true" role="presentation" draggable="false" decoding="async" loading="eager" fetchpriority="low">';
    }

    private static function background_attr($slide, $is_video) {
        if ($slide['fit'] !== 'contain') {
            return '';
        }
        $bg = in_array($slide['fit_background'], array('blur', 'white', 'black'), true) ? $slide['fit_background'] : 'blur';
        if ($is_video && $bg === 'blur') {
            $bg = 'black';
        }
        return ' data-pmg-background="' . esc_attr($bg) . '"';
    }

    public static function slide_html($slide) {
        $is_video = $slide['type'] === 'video';
        $contain = $slide['fit'] === 'contain';
        $bg = self::background_attr($slide, $is_video);
        if ($is_video) {
            return '<div class="pmg-slide"' . $bg . '><video class="pmg-main-video"' . ($contain ? ' data-pmg-fit="contain"' : '')
                . ' controls playsinline preload="metadata" width="' . esc_attr($slide['width']) . '" height="' . esc_attr($slide['height'])
                . '" src="' . esc_url($slide['src']) . '"></video></div>';
        }
        $backdrop = ($contain && $slide['fit_background'] === 'blur') ? self::fit_backdrop($slide) : '';
        return '<div class="pmg-slide"' . $bg . '>' . $backdrop
            . '<img class="pmg-main-image"' . ($contain ? ' data-pmg-fit="contain"' : '')
            . ' src="' . esc_url($slide['src']) . '" srcset="' . esc_attr($slide['srcset']) . '" sizes="' . esc_attr($slide['sizes'])
            . '" width="' . esc_attr($slide['width']) . '" height="' . esc_attr($slide['height'])
            . '" alt="' . esc_attr($slide['alt']) . '" style="object-position:' . esc_attr($slide['x'] . '% ' . $slide['y'] . '%')
            . ';transform:scale(' . esc_attr($slide['zoom'] / 100) . ')"></div>';
    }

    public static function thumb_html($index, $slide) {
        $label = ($slide['type'] === 'video' ? 'View video ' : 'View image ') . ($index + 1);
        if ($slide['type'] === 'video') {
            $src = $slide['src'];
            $thumb_src = strpos($src, '#') === false ? $src . '#t=0.1' : $src;
            $inner = '<span class="pmg-thumb-media"><video class="pmg-thumb-video" muted preload="metadata" playsinline aria-hidden="true" tabindex="-1" src="'
                . esc_url($thumb_src) . '"></video><span class="pmg-thumb-play" aria-hidden="true">' . self::icon('play') . '</span></span>';
        } else {
            $inner = wp_get_attachment_image($slide['id'], 'medium_large', false, array(
                'alt' => $slide['alt'],
                'loading' => 'lazy',
                'decoding' => 'async',
                'sizes' => '(max-width: 767px) 25vw, 20vw',
            ));
        }
        return '<button type="button" class="pmg-thumb" data-index="' . esc_attr($index) . '" aria-pressed="' . ($index === 0 ? 'true' : 'false')
            . '" aria-label="' . esc_attr($label) . '">' . $inner . '</button>';
    }

    public static function render($id) {
        $gallery = self::public_gallery($id);
        if (!$gallery) {
            return '';
        }
        $id = (int) $id;
        $config = self::config($id);
        $settings = self::sanitize_settings(get_option(PMG_OPTION_KEY, array()));
        $slides = self::slides($id);
        if (!$slides) {
            return '';
        }
        self::register_assets();
        wp_enqueue_style('pmg-gallery');
        wp_enqueue_script('pmg-gallery');

        $vars = array(
            'radius' => array('radius', 'px'),
            'thumb_radius' => array('thumb-radius', 'px'),
            'thumb_gap' => array('thumb-gap', 'px'),
            'text_size' => array('text-size', 'px'),
            'line_height' => array('line-height', ''),
            'caption_color' => array('caption-color', ''),
            'caption_bg' => array('caption-bg', ''),
            'caption_left' => array('caption-left', '%'),
            'caption_top' => array('caption-top', '%'),
            'caption_max_width' => array('caption-max-width', '%'),
            'accent' => array('accent', ''),
            'duration' => array('duration', 'ms'),
            'ratio' => array('ratio', ''),
        );
        $style = '';
        foreach ($vars as $key => $var) {
            $style .= '--pmg-' . $var[0] . ':' . $settings[$key] . $var[1] . ';';
        }
        $style .= '--pmg-font:' . self::fonts()[$settings['font']] . ';';

        $first = $slides[0];
        $count = count($slides);
        $title = get_the_title($id);
        ob_start(); ?>
<section class="pmg" data-pmg data-gallery-id="<?php echo esc_attr($id); ?>" data-autoplay="<?php echo esc_attr($config['autoplay']); ?>" data-interval="<?php echo esc_attr($config['interval'] * 1000); ?>" data-transition="<?php echo esc_attr($settings['transition']); ?>" data-duration="<?php echo esc_attr($settings['duration']); ?>" data-load-effect="<?php echo esc_attr($settings['load_effect']); ?>" data-text-fade="<?php echo esc_attr($settings['text_fade']); ?>" data-captions="<?php echo esc_attr($config['captions']); ?>"<?php echo $title ? ' aria-label="' . esc_attr($title) . '"' : ''; ?> style="<?php echo esc_attr($style); ?>">
 <div class="pmg-stage"><?php echo self::slide_html($first); ?>
<?php if ($config['captions']) { ?><div class="pmg-caption" data-pmg-caption<?php echo $first['caption'] === '' ? ' hidden' : ''; ?>><?php echo esc_html($first['caption']); ?></div><?php } ?>
<?php if ($count > 1 && $config['main_arrows']) { ?><button type="button" class="pmg-nav pmg-nav-left pmg-prev" aria-label="Previous item"><?php echo self::icon('left'); ?></button><button type="button" class="pmg-nav pmg-nav-right pmg-next" aria-label="Next item"><?php echo self::icon('right'); ?></button><?php } ?>
<?php if ($count > 1 && $config['autoplay']) { ?><button type="button" class="pmg-nav pmg-play" aria-label="Pause slideshow" aria-pressed="true"><?php echo self::icon('pause') . self::icon('play'); ?></button><?php } ?></div>
 <div class="pmg-thumbnail-nav"><div class="pmg-thumbnails" aria-label="Gallery media"><?php foreach ($slides as $index => $slide) { echo self::thumb_html($index, $slide); } ?></div>
<?php if ($count > 1 && $config['thumb_arrows']) { ?><button type="button" class="pmg-nav pmg-nav-left pmg-strip-prev" aria-label="Scroll thumbnails left"><?php echo self::icon('left'); ?></button><button type="button" class="pmg-nav pmg-nav-right pmg-strip-next" aria-label="Scroll thumbnails right"><?php echo self::icon('right'); ?></button><?php } ?></div>
 <p class="pmg-status" role="status" aria-live="polite"></p><p class="pmg-error" role="alert" hidden>Unable to load this item.</p>
 <script class="pmg-data" type="application/json"><?php echo wp_json_encode(array('slides' => $slides), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
</section>
<?php
        return ob_get_clean();
    }
}
