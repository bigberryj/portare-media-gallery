<?php
/**
 * Plugin Name: Portare Media Gallery
 * Description: Custom image and video galleries built from the Media Library or uploads and placed anywhere with a shortcode, matching the Portare gallery look and viewport-fit scaling.
 * Version: 1.0.0
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * License: MIT
 * Text Domain: portare-media-gallery
 */
defined('ABSPATH') || exit;
define('PMG_VERSION', '1.0.0');
define('PMG_PLUGIN_FILE', __FILE__);
define('PMG_PLUGIN_DIR', plugin_dir_path(__FILE__));
define('PMG_OPTION_KEY', 'pmg_settings');

require_once PMG_PLUGIN_DIR . 'includes/class-pmg.php';
require_once PMG_PLUGIN_DIR . 'includes/class-pmg-admin.php';

add_action('plugins_loaded', static function () {
    add_action('init', array('PMG', 'register_post_type'));
    add_filter('use_block_editor_for_post_type', static function ($use, $post_type) {
        return $post_type === 'pmg_gallery' ? false : $use;
    }, 10, 2);
    PMG::init();
    PMG_Admin::init();
});
