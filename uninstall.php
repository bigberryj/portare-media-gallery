<?php
/** Retention is intentional: uninstall never deletes galleries, metadata or media. */
defined('WP_UNINSTALL_PLUGIN') || exit;
// Keep pmg_settings, _pmg_config, _pmg_items and pmg_gallery posts for reinstallation.
