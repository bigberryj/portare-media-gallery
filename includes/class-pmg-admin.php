<?php
defined('ABSPATH') || exit;

/** Admin UI: gallery editor meta box, save handler and appearance settings. */
class PMG_Admin {
    public static function init() {
        add_action('add_meta_boxes', array(__CLASS__, 'meta_boxes'));
        add_action('save_post_pmg_gallery', array(__CLASS__, 'save'));
        add_action('admin_enqueue_scripts', array(__CLASS__, 'assets'));
        add_action('admin_menu', array(__CLASS__, 'menu'));
        add_action('admin_init', array(__CLASS__, 'settings'));
        add_filter('manage_pmg_gallery_posts_columns', array(__CLASS__, 'columns'));
        add_action('manage_pmg_gallery_posts_custom_column', array(__CLASS__, 'column'), 10, 2);
    }

    public static function meta_boxes() {
        add_meta_box('pmg_gallery_items', 'Gallery Media & Display', array(__CLASS__, 'meta_box'), 'pmg_gallery', 'normal', 'high');
    }

    public static function assets($hook) {
        $screen = function_exists('get_current_screen') ? get_current_screen() : null;
        if (!$screen || $screen->post_type !== 'pmg_gallery' || !in_array($hook, array('post.php', 'post-new.php'), true)) {
            return;
        }
        wp_enqueue_media();
        wp_enqueue_script('pmg-admin', plugins_url('assets/admin.js', PMG_PLUGIN_FILE), array('jquery', 'jquery-ui-sortable'), PMG_VERSION, true);
        wp_enqueue_style('pmg-admin', plugins_url('assets/admin.css', PMG_PLUGIN_FILE), array(), PMG_VERSION);
    }

    public static function select($name, $value, $choices, $id = '') {
        echo '<select name="' . esc_attr($name) . '"' . ($id ? ' id="' . esc_attr($id) . '"' : '') . '>';
        foreach ($choices as $key => $label) {
            echo '<option value="' . esc_attr($key) . '" ' . selected($value, $key, false) . '>' . esc_html($label) . '</option>';
        }
        echo '</select>';
    }

    public static function meta_box() {
        global $post;
        if (!$post || $post->post_type !== 'pmg_gallery') {
            return;
        }
        $id = PMG::id($post->ID);
        $c = PMG::config($post->ID);
        $items = PMG::items($post->ID);
        echo '<div id="pmg_gallery_items_box"><div class="pmg-panel">';
        if ($id) {
            $shortcode = '[portare_media_gallery id="' . $id . '"]';
            echo '<div class="pmg-shortcode-box"><label for="pmg_shortcode">Gallery shortcode</label><div class="pmg-shortcode-controls"><input type="text" id="pmg_shortcode" class="code" readonly value="' . esc_attr($shortcode) . '" aria-describedby="pmg_shortcode_help"><button type="button" class="button pmg-copy-shortcode">Copy shortcode</button></div><p id="pmg_shortcode_help">Paste into a Brizy shortcode element or a WordPress Shortcode block on any page. Publish the gallery before displaying it publicly.</p><p class="pmg-copy-status" role="status" aria-live="polite"></p></div>';
        } else {
            echo '<div class="pmg-shortcode-box"><p>Save this gallery to generate its shortcode.</p></div>';
        }
        wp_nonce_field('pmg_save_' . $post->ID, 'pmg_nonce');
        echo '<input type="hidden" name="pmg_present" value="1">';
        echo '<div class="pmg-config-box"><h3>Display settings for this gallery</h3>';
        foreach (array(
            'autoplay' => 'Automatically rotate items',
            'main_arrows' => 'Show main image overlay arrows',
            'thumb_arrows' => 'Show thumbnail strip overlay arrows',
            'captions' => 'Show caption overlay on the main item',
        ) as $key => $label) {
            echo '<p class="pmg-field"><label for="pmg_' . esc_attr($key) . '">' . esc_html($label) . '</label><input type="hidden" name="pmg_config[' . esc_attr($key) . ']" value="0"><input type="checkbox" id="pmg_' . esc_attr($key) . '" name="pmg_config[' . esc_attr($key) . ']" value="1" ' . checked($c[$key], 1, false) . '></p>';
        }
        echo '<p class="pmg-field"><label for="pmg_interval">Autoplay interval (seconds)</label><input type="number" id="pmg_interval" name="pmg_config[interval]" min="1" max="120" step="0.1" value="' . esc_attr($c['interval']) . '"></p></div>';
        echo '<div class="pmg-admin-gallery"><p><strong>Media items</strong></p><p>Select images and videos from the Media Library or upload new ones. Drag rows or use Up/Down to set order. Remove only removes the item from this gallery; it never deletes the Media Library file. Focus and zoom apply to images. Fit background applies when Fit whole image is chosen (blurred falls back to black for videos).</p><input type="hidden" name="pmg_items_present" value="1"><button type="button" class="button button-secondary pmg-add-media">Add images &amp; videos</button><p class="pmg-admin-status" role="status" aria-live="polite"></p><ol class="pmg-admin-rows">';
        foreach ($items as $i => $row) {
            self::row($i, $row);
        }
        echo '</ol><template id="pmg-row-template">';
        self::row('__INDEX__', array('id' => 0, 'caption' => '', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'));
        echo '</template></div></div></div>';
    }

    public static function row($index, $item) {
        $prefix = 'pmg_items[' . $index . ']';
        $kind = $item['id'] ? PMG::media_kind($item['id']) : '';
        $label = $kind === 'video' ? 'Video' : 'Image';
        echo '<li class="pmg-admin-row" data-id="' . esc_attr($item['id']) . '"><div class="pmg-row-heading"><span class="pmg-drag" tabindex="0" aria-label="Drag item to reorder">↕</span><span class="pmg-preview">';
        if ($kind === 'image') {
            echo wp_get_attachment_image($item['id'], 'thumbnail');
        } elseif ($kind === 'video') {
            echo '<span class="pmg-preview-video" aria-hidden="true">▶</span>';
        }
        echo '</span><span class="pmg-media-label">' . esc_html($label) . ($item['id'] ? ' #' . esc_html($item['id']) : '') . '</span> <button type="button" class="button pmg-up">Up</button> <button type="button" class="button pmg-down">Down</button> <button type="button" class="button pmg-remove">Remove</button></div><input class="pmg-media-id" type="hidden" name="' . esc_attr($prefix . '[id]') . '" value="' . esc_attr($item['id']) . '">';
        echo '<label for="pmg_caption_' . esc_attr($index) . '">Caption (shown over this item)</label><textarea class="pmg-caption" id="pmg_caption_' . esc_attr($index) . '" name="' . esc_attr($prefix . '[caption]') . '" rows="2">' . esc_textarea($item['caption']) . '</textarea>';
        echo '<div class="pmg-fields">';
        foreach (array(
            'x' => array('Horizontal focus (%)', 0, 100),
            'y' => array('Vertical focus (%)', 0, 100),
            'zoom' => array('Zoom (%)', 100, 200),
        ) as $key => $spec) {
            echo '<label class="pmg-framing">' . esc_html($spec[0]) . ' <input type="number" min="' . esc_attr($spec[1]) . '" max="' . esc_attr($spec[2]) . '" name="' . esc_attr($prefix . '[' . $key . ']') . '" value="' . esc_attr($item[$key]) . '"></label>';
        }
        echo '<label class="pmg-framing">Display ' ;
        self::select($prefix . '[fit]', $item['fit'], array('cover' => 'Fill frame / crop', 'contain' => 'Fit whole image'));
        echo '</label><label class="pmg-framing">Fit background ';
        self::select($prefix . '[fit_background]', $item['fit_background'], array('blur' => 'Blurred image', 'white' => 'White', 'black' => 'Black'));
        echo '</label></div></li>';
    }

    public static function save($id) {
        if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) {
            return;
        }
        if (wp_is_post_revision($id) || wp_is_post_autosave($id) || get_post_type($id) !== 'pmg_gallery' || !current_user_can('edit_post', $id)) {
            return;
        }
        if (!isset($_POST['pmg_present'], $_POST['pmg_nonce']) || !is_string($_POST['pmg_nonce']) || !wp_verify_nonce(wp_unslash($_POST['pmg_nonce']), 'pmg_save_' . $id)) {
            return;
        }
        update_post_meta($id, '_pmg_config', PMG::sanitize_config(wp_unslash($_POST['pmg_config'] ?? array())));
        if (isset($_POST['pmg_items_present'])) {
            update_post_meta($id, '_pmg_items', PMG::sanitize_items(wp_unslash($_POST['pmg_items'] ?? array())));
        }
    }

    public static function menu() {
        add_options_page('Portare Media Gallery', 'Portare Media Gallery', 'manage_options', 'portare-media-gallery', array(__CLASS__, 'page'));
    }

    public static function settings() {
        register_setting('pmg_settings_group', PMG_OPTION_KEY, array(
            'type' => 'array',
            'sanitize_callback' => array('PMG', 'sanitize_settings'),
            'default' => PMG::sanitize_settings(array()),
        ));
        add_settings_section('pmg_appearance', 'Typography, appearance and motion', '__return_false', 'portare-media-gallery');
        foreach (PMG::setting_specs() as $key => $spec) {
            add_settings_field('pmg_' . $key, self::field_label($key), array(__CLASS__, 'field'), 'portare-media-gallery', 'pmg_appearance', array('key' => $key, 'spec' => $spec));
        }
    }

    public static function field_label($key) {
        $labels = array(
            'font' => 'Font',
            'radius' => 'Stage corner radius (px)',
            'thumb_radius' => 'Thumbnail corner radius (px)',
            'thumb_gap' => 'Thumbnail gap (px)',
            'text_size' => 'Caption text size (px)',
            'line_height' => 'Caption line height',
            'caption_color' => 'Caption text colour',
            'caption_bg' => 'Caption background colour',
            'caption_left' => 'Caption distance from left (%)',
            'caption_top' => 'Caption distance from top (%)',
            'caption_max_width' => 'Caption max width (%)',
            'accent' => 'Selected thumbnail accent',
            'transition' => 'Image transition',
            'duration' => 'Transition duration (ms)',
            'load_effect' => 'On-load effect',
            'ratio' => 'Stage aspect ratio (width / height)',
            'text_fade' => 'Fade caption text on change',
        );
        return $labels[$key] ?? ucwords(str_replace('_', ' ', $key));
    }

    public static function field($args) {
        $s = PMG::sanitize_settings(get_option(PMG_OPTION_KEY, array()));
        $key = $args['key'];
        $spec = $args['spec'];
        $name = PMG_OPTION_KEY . '[' . $key . ']';
        if ($spec[0] === 'select') {
            self::select($name, $s[$key], $spec[2]);
        } elseif ($spec[0] === 'bool') {
            echo '<input type="hidden" name="' . esc_attr($name) . '" value="0"><input type="checkbox" name="' . esc_attr($name) . '" value="1" ' . checked($s[$key], 1, false) . '>';
        } else {
            echo '<input type="' . ($spec[0] === 'color' ? 'color' : 'number') . '" name="' . esc_attr($name) . '" value="' . esc_attr($s[$key]) . '"';
            if ($spec[0] === 'number') {
                echo ' min="' . esc_attr($spec[2]) . '" max="' . esc_attr($spec[3]) . '" step="0.01"';
            }
            echo '>';
        }
    }

    public static function page() {
        if (!current_user_can('manage_options')) {
            return;
        }
        echo '<div class="wrap"><h1>Portare Media Gallery</h1><p>Typography uses fixed local font stacks; no arbitrary CSS or remote fonts. Settings apply to all Portare Media Galleries.</p><form action="options.php" method="post">';
        settings_fields('pmg_settings_group');
        do_settings_sections('portare-media-gallery');
        submit_button();
        echo '</form></div>';
    }

    public static function columns($columns) {
        $columns['pmg_shortcode'] = 'Shortcode';
        $columns['pmg_items'] = 'Items';
        return $columns;
    }

    public static function column($column, $post_id) {
        if ($column === 'pmg_shortcode') {
            echo '<code>[portare_media_gallery id="' . esc_html(PMG::id($post_id)) . '"]</code>';
        } elseif ($column === 'pmg_items') {
            echo esc_html(count(PMG::items($post_id)));
        }
    }
}
