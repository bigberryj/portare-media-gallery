<?php
/* Minimal WordPress doubles for standalone tests. Not a WordPress implementation. */
if (!defined('ABSPATH')) { define('ABSPATH', __DIR__ . '/'); }
if (!defined('PMG_VERSION')) { define('PMG_VERSION', '1.0.1'); }
if (!defined('PMG_PLUGIN_FILE')) { define('PMG_PLUGIN_FILE', dirname(__DIR__) . '/portare-media-gallery.php'); }
if (!defined('PMG_PLUGIN_DIR')) { define('PMG_PLUGIN_DIR', dirname(__DIR__) . '/'); }
if (!defined('PMG_OPTION_KEY')) { define('PMG_OPTION_KEY', 'pmg_settings'); }

function pmg_reset_state() {
    $GLOBALS['pmg_meta'] = array();
    $GLOBALS['pmg_options'] = array();
    $GLOBALS['pmg_galleries'] = array(
        104 => array('ID' => 104, 'post_type' => 'pmg_gallery', 'post_status' => 'publish', 'title' => 'Test Gallery', 'post_password' => ''),
    );
    $GLOBALS['pmg_media'] = array(
        11 => array('kind' => 'image', 'url' => 'https://example.test/wp-content/uploads/11.jpg', 'width' => 1600, 'height' => 1000, 'mime' => 'image/jpeg', 'alt' => 'Chair view'),
        12 => array('kind' => 'image', 'url' => 'https://example.test/wp-content/uploads/12.jpg', 'width' => 1600, 'height' => 1000, 'mime' => 'image/jpeg', 'alt' => ''),
        13 => array('kind' => 'image', 'url' => 'https://example.test/wp-content/uploads/13.jpg', 'width' => 1600, 'height' => 1000, 'mime' => 'image/jpeg', 'alt' => ''),
        14 => array('kind' => 'image', 'url' => 'https://example.test/wp-content/uploads/14.jpg', 'width' => 1600, 'height' => 1000, 'mime' => 'image/jpeg', 'alt' => ''),
        15 => array('kind' => 'image', 'url' => 'https://example.test/wp-content/uploads/15.jpg', 'width' => 1600, 'height' => 1000, 'mime' => 'image/jpeg', 'alt' => ''),
        16 => array('kind' => 'video', 'url' => 'https://example.test/wp-content/uploads/16.mp4', 'width' => 1280, 'height' => 720, 'mime' => 'video/mp4', 'alt' => ''),
        17 => array('kind' => 'file', 'url' => 'https://example.test/wp-content/uploads/17.pdf', 'width' => 0, 'height' => 0, 'mime' => 'application/pdf', 'alt' => ''),
    );
    $GLOBALS['pmg_cap'] = true;
    $GLOBALS['pmg_revision'] = false;
    $GLOBALS['pmg_autosave'] = false;
    $GLOBALS['pmg_password'] = false;
    $GLOBALS['pmg_removed'] = array();
    $GLOBALS['pmg_enqueued'] = array();
    $GLOBALS['pmg_registered_styles'] = array();
    $GLOBALS['pmg_registered_scripts'] = array();
    $GLOBALS['pmg_shortcodes'] = array();
    $GLOBALS['pmg_hooks'] = array();
    $GLOBALS['pmg_cpt_args'] = array();
    $GLOBALS['pmg_settings_fields'] = array();
    $GLOBALS['pmg_registered_settings'] = array();
    $GLOBALS['pmg_meta_boxes'] = array();
    $GLOBALS['pmg_attachment_image_calls'] = array();
    $GLOBALS['pmg_meta_box_display_hook'] = '';
    $_POST = array();
}
pmg_reset_state();

function add_action($hook, $cb, $priority = 10, $accepted = 1) {
    $GLOBALS['pmg_hooks'][$hook][$priority][] = array($cb, $accepted);
}
function add_filter($hook, $cb, $priority = 10, $accepted = 1) { add_action($hook, $cb, $priority, $accepted); }
function add_shortcode($name, $cb) { $GLOBALS['pmg_shortcodes'][$name] = $cb; }
function register_post_type($name, $args) { $GLOBALS['pmg_cpt_args'][$name] = $args; }
function register_setting($group, $name, $args) { $GLOBALS['pmg_registered_settings'] = array($group, $name, $args); }
function add_settings_section($id, $title, $cb, $page) {}
function add_settings_field($id, $title, $cb, $page, $section, $args = array()) { $GLOBALS['pmg_settings_fields'][$args['key']] = $args; }
function add_options_page($title, $menu, $cap, $slug, $cb) { $GLOBALS['pmg_options_page'] = array($slug, $cb); }
function add_meta_box($id, $title, $cb, $screen, $context = 'advanced', $priority = 'default') {
    $GLOBALS['pmg_meta_boxes'][$id] = array($cb, $screen, $context, $priority);
}

function get_post_meta($id, $key, $single = true) {
    if (isset($GLOBALS['pmg_meta'][$id]) && array_key_exists($key, $GLOBALS['pmg_meta'][$id])) {
        return $GLOBALS['pmg_meta'][$id][$key];
    }
    if ($key === '_wp_attachment_image_alt' && isset($GLOBALS['pmg_media'][$id]['alt'])) {
        return $GLOBALS['pmg_media'][$id]['alt'];
    }
    return '';
}
function update_post_meta($id, $key, $value) { $GLOBALS['pmg_meta'][$id][$key] = $value; }
function get_option($key, $default = false) { return array_key_exists($key, $GLOBALS['pmg_options']) ? $GLOBALS['pmg_options'][$key] : $default; }
function get_post($id) {
    if (isset($GLOBALS['pmg_galleries'][$id])) {
        $row = $GLOBALS['pmg_galleries'][$id];
        return (object) array('ID' => $row['ID'], 'post_type' => $row['post_type'], 'post_status' => $row['post_status'], 'post_password' => $row['post_password']);
    }
    return null;
}
function get_post_type($id) {
    if (isset($GLOBALS['pmg_galleries'][$id])) { return $GLOBALS['pmg_galleries'][$id]['post_type']; }
    if (isset($GLOBALS['pmg_media'][$id])) { return 'attachment'; }
    return 'post';
}
function get_post_status($id) {
    if (isset($GLOBALS['pmg_galleries'][$id])) { return $GLOBALS['pmg_galleries'][$id]['post_status']; }
    return 'draft';
}
function post_password_required($id) { return (bool) $GLOBALS['pmg_password']; }
function get_the_title($id) {
    if (isset($GLOBALS['pmg_galleries'][$id])) { return $GLOBALS['pmg_galleries'][$id]['title']; }
    return '';
}
function get_post_mime_type($id) { return $GLOBALS['pmg_media'][$id]['mime'] ?? ''; }
function wp_attachment_is_image($id) { return ($GLOBALS['pmg_media'][$id]['kind'] ?? '') === 'image'; }
function wp_get_attachment_image_src($id, $size = 'thumbnail') {
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m || $m['kind'] !== 'image') { return false; }
    return array($m['url'], $m['width'], $m['height']);
}
function wp_get_attachment_image_srcset($id, $size = 'medium_large') {
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m || $m['kind'] !== 'image') { return ''; }
    return array_key_exists('srcset', $m) ? $m['srcset'] : 'https://example.test/' . $id . '-600.jpg 600w, https://example.test/' . $id . '-1600.jpg 1600w';
}
function wp_get_attachment_image_sizes($id, $size = 'medium_large') {
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m || $m['kind'] !== 'image') { return ''; }
    return array_key_exists('sizes', $m) ? $m['sizes'] : '(max-width: 1600px) 100vw, 1600px';
}
function wp_get_attachment_image($id, $size = 'thumbnail', $icon = false, $attrs = array()) {
    $GLOBALS['pmg_attachment_image_calls'][] = array('id' => $id, 'size' => $size, 'attrs' => $attrs);
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m) { return ''; }
    $alt = isset($attrs['alt']) ? $attrs['alt'] : '';
    return '<img src="' . esc_url($m['url']) . '" alt="' . esc_attr($alt) . '">';
}
function wp_get_attachment_url($id) {
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m || !in_array($m['kind'], array('image', 'video'), true)) { return false; }
    return $m['url'];
}
function wp_get_attachment_metadata($id) {
    $m = $GLOBALS['pmg_media'][$id] ?? null;
    if (!$m) { return false; }
    return array('width' => $m['width'], 'height' => $m['height']);
}
function sanitize_textarea_field($value) { return trim(strip_tags((string) $value)); }
function wp_strip_all_tags($value) { return strip_tags((string) $value); }
function wp_unslash($value) {
    if (is_array($value)) {
        $out = array();
        foreach ($value as $k => $v) { $out[$k] = wp_unslash($v); }
        return $out;
    }
    return is_string($value) ? stripslashes($value) : $value;
}
function wp_verify_nonce($nonce, $action) { return $nonce === 'valid' && $action === 'pmg_save_104'; }
function wp_is_post_revision($id) { return (bool) $GLOBALS['pmg_revision']; }
function wp_is_post_autosave($id) { return (bool) $GLOBALS['pmg_autosave']; }
function current_user_can($cap, $id = 0) { return (bool) $GLOBALS['pmg_cap']; }
function esc_attr($v) { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }
function esc_html($v) { return esc_attr($v); }
function esc_textarea($v) { return esc_attr($v); }
function esc_url($v) { return esc_attr($v); }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function wp_nonce_field($action, $name) { echo '<input type="hidden" name="' . esc_attr($name) . '" value="valid">'; }
function checked($a, $b, $echo = true) { $s = $a == $b ? 'checked="checked"' : ''; if ($echo) { echo $s; } return $s; }
function selected($a, $b, $echo = true) { $s = $a == $b ? 'selected="selected"' : ''; if ($echo) { echo $s; } return $s; }
function plugins_url($path, $file) { return 'https://example.test/wp-content/plugins/portare-media-gallery/' . $path; }
function wp_register_style($handle, $src, $deps = array(), $ver = false, $media = 'all') { $GLOBALS['pmg_registered_styles'][$handle] = array($src, $deps, $ver); }
function wp_register_script($handle, $src, $deps = array(), $ver = false, $footer = false) { $GLOBALS['pmg_registered_scripts'][$handle] = array($src, $deps, $ver, $footer); }
function wp_enqueue_style($handle) { $GLOBALS['pmg_enqueued'][] = array('style', $handle); }
function wp_enqueue_script($handle) { $GLOBALS['pmg_enqueued'][] = array('script', $handle); }
function wp_style_is($handle, $list = 'enqueued') { return $list === 'registered' ? isset($GLOBALS['pmg_registered_styles'][$handle]) : in_array(array('style', $handle), $GLOBALS['pmg_enqueued'], true); }
function wp_script_is($handle, $list = 'enqueued') { return $list === 'registered' ? isset($GLOBALS['pmg_registered_scripts'][$handle]) : in_array(array('script', $handle), $GLOBALS['pmg_enqueued'], true); }
function get_current_screen() { return (object) array('post_type' => $GLOBALS['pmg_screen_post_type'] ?? ''); }
function wp_enqueue_media() {}
function settings_fields($group) {}
function do_settings_sections($page) {}
function submit_button() {}
