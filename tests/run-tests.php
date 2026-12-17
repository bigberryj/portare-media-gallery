<?php
require __DIR__ . '/../qa/wp-stubs.php';
require __DIR__ . '/../includes/class-pmg.php';
require __DIR__ . '/../includes/class-pmg-admin.php';

$count = 0;
function test($condition, $label) {
    global $count;
    $count++;
    if (!$condition) {
        fwrite(STDERR, "FAIL: $label\n");
        exit(1);
    }
}

/* Sanitizers and defaults */
$c = PMG::sanitize_config(null);
test($c === PMG::config_defaults(), 'config defaults');
foreach (array(null, array(), new stdClass(), '-1', '0', '01', '1a', '1.0', '1e2', '+1', ' 1', '1 ', '999999999999999999999999') as $bad) {
    test(PMG::id($bad) === 0, 'reject malformed ID');
}
test(PMG::id('104') === 104, 'valid ID');
test(PMG::id(104) === 104, 'integer ID');
foreach (array(null, array(), new stdClass(), 'yes', 'true', '1garbage', 2, -1) as $bad) {
    test(PMG::flag($bad) === 0, 'strict booleans');
}
test(PMG::flag('1') === 1, 'literal checkbox flag');

$c = PMG::sanitize_config(array('autoplay' => array(1), 'captions' => 'garbage', 'main_arrows' => '1', 'thumb_arrows' => 0, 'interval' => 999));
test($c['autoplay'] === 0, 'structured flag rejected');
test($c['captions'] === 0, 'captions flag strict');
test($c['main_arrows'] === 1, 'main arrow flag');
test($c['thumb_arrows'] === 0, 'thumb arrow off');
test($c['interval'] === 120, 'interval maximum');
test(PMG::sanitize_config(array('interval' => -2))['interval'] === 1, 'interval minimum');
test(PMG::sanitize_config(array('interval' => array(9)))['interval'] === 5, 'structured number default');

$s = PMG::sanitize_settings(array(
    'font' => 'Arial;position:fixed',
    'text_size' => 999,
    'caption_color' => 'red',
    'caption_bg' => '#ABCDEF',
    'ratio' => 0.01,
    'duration' => array(2),
    'text_fade' => 'garbage',
    'transition' => 'evil',
    'load_effect' => 'spin',
    'caption_max_width' => 999,
));
test($s['font'] === 'inherit', 'font allowlist');
test($s['text_size'] === 48, 'text size clamp');
test($s['caption_color'] === '#ffffff', 'invalid color rejected');
test($s['caption_bg'] === '#abcdef', 'color canonical lowercase');
test($s['ratio'] === 0.5, 'ratio clamp');
test($s['duration'] === 250, 'structured duration rejected');
test($s['text_fade'] === 0, 'text fade strict');
test($s['transition'] === 'fade', 'transition allowlist');
test($s['load_effect'] === 'none', 'load effect allowlist');
test($s['caption_max_width'] === 100, 'caption max width clamp');
test(count(PMG::sanitize_settings('bad')) === count(PMG::setting_specs()), 'settings defaults cover every field');

/* Media item validation */
$rows = PMG::sanitize_items(array(
    'bad',
    array('id' => 11, 'caption' => "Maple Grain\nWhistler <script>x</script>", 'x' => -8, 'y' => 200, 'zoom' => 500, 'fit' => 'contain', 'fit_background' => 'white'),
    array('id' => 11, 'caption' => 'Duplicate'),
    array('id' => 16, 'caption' => 'Video clip', 'x' => 20, 'y' => 30, 'zoom' => 150, 'fit' => 'cover'),
    array('id' => 17),
    array('id' => '-12'),
    array('id' => array(12)),
    array('id' => 999),
));
test(count($rows) === 2, 'items validate images and videos, drop unsupported/duplicates');
test($rows[0]['id'] === 11 && $rows[1]['id'] === 16, 'item order preserved');
test($rows[0]['x'] === 0 && $rows[0]['y'] === 100 && $rows[0]['zoom'] === 200, 'framing clamped');
test($rows[0]['fit'] === 'contain' && $rows[0]['fit_background'] === 'white', 'fit choices');
test(strpos($rows[0]['caption'], '<script>') === false && strpos($rows[0]['caption'], "\n") !== false, 'caption plain text keeps newlines');
test(PMG::sanitize_items('bad') === array(), 'malformed items structure');
test(strlen(PMG::sanitize_items(array(array('id' => 11, 'caption' => str_repeat('a', 700))))[0]['caption']) === 500, 'caption length capped');

for ($i = 200; $i < 270; $i++) {
    $GLOBALS['pmg_media'][$i] = array('kind' => 'image', 'url' => 'https://example.test/' . $i . '.jpg', 'width' => 100, 'height' => 100, 'mime' => 'image/jpeg', 'alt' => '');
}
$many = array();
for ($i = 200; $i < 270; $i++) {
    $many[] = array('id' => $i);
}
test(count(PMG::sanitize_items($many)) === PMG::MAX_ITEMS, 'item count capped at 60');

/* Gallery lookup and render */
pmg_reset_state();
$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(
    array('id' => 11, 'caption' => "Maple Grain Style\nWhistler, BC"),
    array('id' => 12, 'caption' => 'Second image'),
    array('id' => 13),
    array('id' => 14),
    array('id' => 15),
    array('id' => 16, 'caption' => 'Walkthrough video'),
);
$GLOBALS['pmg_meta'][104]['_pmg_config'] = array('autoplay' => 0, 'interval' => 5, 'main_arrows' => 1, 'thumb_arrows' => 1, 'captions' => 1);

test(!PMG::public_gallery(0), 'zero gallery rejected');
test(PMG::public_gallery(104) !== false, 'published gallery accepted');
$GLOBALS['pmg_galleries'][104]['post_status'] = 'draft';
test(PMG::render(104) === '', 'draft gallery inaccessible');
$GLOBALS['pmg_galleries'][104]['post_status'] = 'publish';
$GLOBALS['pmg_password'] = true;
test(PMG::render(104) === '', 'password gallery inaccessible');
$GLOBALS['pmg_password'] = false;

$slides = PMG::slides(104);
test(count($slides) === 6, 'slides include images and video');
test($slides[0]['type'] === 'image' && $slides[0]['src'] === 'https://example.test/wp-content/uploads/11.jpg', 'image slide payload');
test($slides[0]['alt'] === 'Chair view' && $slides[0]['caption'] === "Maple Grain Style\nWhistler, BC", 'image alt and caption');
test($slides[5]['type'] === 'video' && $slides[5]['src'] === 'https://example.test/wp-content/uploads/16.mp4', 'video slide payload');
test($slides[5]['width'] === 1280 && $slides[5]['height'] === 720, 'video metadata dimensions');

$html = PMG::render(104);
test(strpos($html, 'class="pmg"') !== false, 'render root');
test(strpos($html, 'data-gallery-id="104"') !== false, 'render gallery id');
test(strpos($html, 'data-captions="1"') !== false, 'captions attribute');
test(strpos($html, 'class="pmg-caption"') !== false, 'caption overlay rendered');
test(strpos($html, "Maple Grain Style\nWhistler, BC") !== false, 'caption newline preserved');
test(substr_count($html, 'class="pmg-thumb"') === 6, 'six thumbnails rendered');
test(strpos($html, 'class="pmg-main-image"') !== false, 'first image rendered');
test(strpos($html, 'pmg-prev') !== false && strpos($html, 'pmg-strip-prev') !== false, 'arrow sets rendered');
test(strpos($html, 'pmg-play') === false, 'autoplay off emits no play control');
test(strpos($html, 'class="pmg-thumb-video"') !== false && strpos($html, 'class="pmg-thumb-play"') !== false, 'video thumbnail rendered with play badge');
test(strpos($html, 'class="pmg-main-video"') === false, 'first slide is image');
test(strpos($html, 'class="pmg-thumbnails" aria-label="Gallery media"') !== false, 'filmstrip label');

preg_match('/<script class="pmg-data" type="application\/json">(.*?)<\/script>/s', $html, $match);
test(isset($match[1]), 'JSON data script rendered');
$data = json_decode($match[1], true);
test(is_array($data) && count($data['slides']) === 6, 'JSON payload has six slides');
test($data['slides'][5]['type'] === 'video' && $data['slides'][5]['caption'] === 'Walkthrough video', 'JSON video data');

foreach ($GLOBALS['pmg_attachment_image_calls'] as $call) {
    test($call['size'] === 'medium_large', 'filmstrip uses medium_large family');
    test($call['attrs']['sizes'] === '(max-width: 767px) 25vw, 20vw', 'filmstrip responsive sizes');
    test($call['attrs']['loading'] === 'lazy' && $call['attrs']['decoding'] === 'async', 'filmstrip lazy/async');
}

/* Shortcode registration and validation */
PMG::init();
test(isset($GLOBALS['pmg_shortcodes']['portare_media_gallery']), 'shortcode registered');
test(PMG::shortcode(array('id' => '104')) !== '', 'shortcode renders explicit ID');
foreach (array('', '0', '-104', '104x', array(104), new stdClass()) as $bad) {
    test(PMG::shortcode(array('id' => $bad)) === '', 'shortcode rejects invalid ID');
}
test(PMG::shortcode(array()) === '', 'shortcode requires explicit ID');

/* Asset wiring */
pmg_reset_state();
PMG::register_assets();
test(isset($GLOBALS['pmg_registered_styles']['pmg-gallery']), 'gallery stylesheet registered');
test(isset($GLOBALS['pmg_registered_scripts']['pmg-viewport']), 'viewport script registered');
test(isset($GLOBALS['pmg_registered_scripts']['pmg-gallery']), 'gallery script registered');
test(in_array('pmg-viewport', $GLOBALS['pmg_registered_scripts']['pmg-gallery'][1], true), 'gallery script depends on viewport script');
test(count($GLOBALS['pmg_enqueued']) === 1 && $GLOBALS['pmg_enqueued'][0] === array('style', 'pmg-gallery'), 'stylesheet enqueued globally, script waits for render');
$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(array('id' => 11));
PMG::render(104);
test(in_array(array('script', 'pmg-gallery'), $GLOBALS['pmg_enqueued'], true), 'render enqueues gallery script');

/* Video-first gallery and fit variants */
pmg_reset_state();
$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(
    array('id' => 16, 'caption' => 'Video first', 'fit' => 'contain', 'fit_background' => 'blur'),
    array('id' => 11, 'caption' => 'Image second', 'fit' => 'contain', 'fit_background' => 'blur'),
);
$html = PMG::render(104);
test(strpos($html, 'class="pmg-main-video"') !== false && strpos($html, 'controls playsinline preload="metadata"') !== false, 'video-first main markup');
test(strpos($html, 'data-pmg-background="black"') !== false, 'video contain blur falls back to black');
test(strpos($html, 'data-pmg-fit="contain"') !== false, 'contain fit attribute present');
preg_match('/<script class="pmg-data" type="application\/json">(.*?)<\/script>/s', $html, $match);
$fitData = json_decode($match[1], true);
test($fitData['slides'][1]['fit'] === 'contain' && $fitData['slides'][1]['fit_background'] === 'blur', 'image slide keeps contain/blur payload');

$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(
    array('id' => 11, 'caption' => '', 'fit' => 'contain', 'fit_background' => 'blur'),
    array('id' => 12),
);
$html = PMG::render(104);
test(strpos($html, 'class="pmg-fit-backdrop"') !== false, 'image contain blur backdrop present in initial markup');
test(strpos($html, 'class="pmg-caption" data-pmg-caption hidden') !== false, 'empty caption hidden');

/* Captions off and independent arrows */
$GLOBALS['pmg_meta'][104]['_pmg_config'] = array('captions' => 0, 'main_arrows' => 0, 'thumb_arrows' => 1, 'autoplay' => 1);
$html = PMG::render(104);
test(strpos($html, 'class="pmg-caption"') === false, 'captions off emits no caption element');
test(strpos($html, 'pmg-prev') === false && strpos($html, 'pmg-strip-prev') !== false, 'main arrows independent of strip arrows');
test(strpos($html, 'pmg-play') !== false && strpos($html, 'pmg-icon-pause') !== false, 'autoplay emits play/pause control');
$GLOBALS['pmg_meta'][104]['_pmg_config'] = array('captions' => 1, 'main_arrows' => 0, 'thumb_arrows' => 0, 'autoplay' => 0);
$html = PMG::render(104);
test(strpos($html, 'pmg-prev') === false && strpos($html, 'pmg-strip-prev') === false, 'both arrow sets can be disabled');

/* Admin settings registration */
pmg_reset_state();
PMG_Admin::init();
PMG_Admin::settings();
test($GLOBALS['pmg_registered_settings'][1] === PMG_OPTION_KEY, 'settings option registered');
test($GLOBALS['pmg_registered_settings'][2]['sanitize_callback'] === array('PMG', 'sanitize_settings'), 'settings sanitizer registered');
test(count($GLOBALS['pmg_settings_fields']) === count(PMG::setting_specs()), 'every setting has a field');

/* Admin save guards and persistence */
pmg_reset_state();
$valid = array(
    'pmg_present' => '1',
    'pmg_items_present' => '1',
    'pmg_nonce' => 'valid',
    'pmg_config' => array('autoplay' => '1', 'interval' => 999, 'captions' => '0', 'main_arrows' => '1', 'thumb_arrows' => '1'),
    'pmg_items' => array(
        array('id' => 11, 'caption' => 'Hello <b>world</b>', 'x' => -4, 'y' => 120, 'zoom' => 400, 'fit' => 'contain', 'fit_background' => 'white'),
        array('id' => 16, 'caption' => 'Clip'),
        array('id' => 16),
        array('id' => 17),
    ),
);
$_POST = $valid;
$GLOBALS['pmg_cap'] = false;
PMG_Admin::save(104);
test(empty($GLOBALS['pmg_meta']), 'unauthorized save rejected');
$GLOBALS['pmg_cap'] = true;
$_POST['pmg_nonce'] = 'bad';
PMG_Admin::save(104);
test(empty($GLOBALS['pmg_meta']), 'invalid nonce rejected');
$_POST['pmg_nonce'] = array('valid');
PMG_Admin::save(104);
test(empty($GLOBALS['pmg_meta']), 'structured nonce rejected');
$_POST = $valid;
$GLOBALS['pmg_revision'] = true;
PMG_Admin::save(104);
test(empty($GLOBALS['pmg_meta']), 'revision guard');
$GLOBALS['pmg_revision'] = false;
$GLOBALS['pmg_autosave'] = true;
PMG_Admin::save(104);
test(empty($GLOBALS['pmg_meta']), 'autosave guard');
$GLOBALS['pmg_autosave'] = false;
$GLOBALS['pmg_galleries'][999] = array('ID' => 999, 'post_type' => 'page', 'post_status' => 'publish', 'title' => 'Page', 'post_password' => '');
$_POST = $valid;
$_POST['pmg_nonce'] = 'valid';
PMG_Admin::save(999);
test(!isset($GLOBALS['pmg_meta'][999]), 'non-gallery post rejected');
PMG_Admin::save(104);
test($GLOBALS['pmg_meta'][104]['_pmg_config']['autoplay'] === 1, 'valid config saved');
test($GLOBALS['pmg_meta'][104]['_pmg_config']['interval'] === 120, 'saved interval clamped');
test($GLOBALS['pmg_meta'][104]['_pmg_config']['captions'] === 0, 'saved captions flag');
test($GLOBALS['pmg_meta'][104]['_pmg_items'][0]['id'] === 11, 'valid items saved');
test($GLOBALS['pmg_meta'][104]['_pmg_items'][0]['caption'] === 'Hello world', 'saved caption sanitized');
test($GLOBALS['pmg_meta'][104]['_pmg_items'][1]['id'] === 16, 'video retained, duplicate/unsupported dropped');
test(count($GLOBALS['pmg_meta'][104]) === 2, 'only plugin metadata touched');

$_POST = $valid;
$_POST['pmg_config'] = 'bad';
$_POST['pmg_items'] = 'bad';
PMG_Admin::save(104);
test($GLOBALS['pmg_meta'][104]['_pmg_config'] === PMG::config_defaults(), 'malformed config saves defaults');
test($GLOBALS['pmg_meta'][104]['_pmg_items'] === array(), 'malformed items save empty safely');

$GLOBALS['pmg_meta'][104] = array('_pmg_items' => array(array('id' => 12, 'caption' => 'Keep me')));
$_POST = array('pmg_present' => '1', 'pmg_nonce' => 'valid', 'pmg_config' => array('autoplay' => 0));
PMG_Admin::save(104);
test($GLOBALS['pmg_meta'][104]['_pmg_items'][0]['id'] === 12, 'absent items field leaves stored items intact');

/* Admin panel and columns */
pmg_reset_state();
$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(
    array('id' => 11, 'caption' => 'One', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 16, 'caption' => 'Two', 'x' => 20, 'y' => 30, 'zoom' => 120, 'fit' => 'contain', 'fit_background' => 'black'),
);
$GLOBALS['pmg_meta'][104]['_pmg_config'] = array('autoplay' => 1, 'interval' => 7, 'main_arrows' => 1, 'thumb_arrows' => 0, 'captions' => 1);
$GLOBALS['post'] = (object) array('ID' => 104, 'post_type' => 'pmg_gallery');
ob_start();
PMG_Admin::meta_box();
$panel = ob_get_clean();
test(strpos($panel, 'pmg_nonce') !== false, 'meta box nonce');
test(strpos($panel, 'value="[portare_media_gallery id=&quot;104&quot;]"') !== false, 'gallery shortcode displayed escaped');
test(strpos($panel, 'id="pmg_shortcode" class="code" readonly') !== false, 'shortcode read only');
test(strpos($panel, 'type="button" class="button pmg-copy-shortcode"') !== false, 'copy button cannot submit');
test(strpos($panel, 'aria-live="polite"') !== false, 'copy feedback live region');
preg_match('/<input type="text" id="pmg_shortcode"[^>]*>/', $panel, $shortcodeInput);
test(isset($shortcodeInput[0]) && strpos($shortcodeInput[0], 'name=') === false, 'shortcode input has no submitted name');
test(strpos($panel, 'pmg_items[0][caption]') !== false && strpos($panel, 'pmg_items[1][caption]') !== false, 'keyed item rows');
test(strpos($panel, 'pmg-row-template') !== false, 'dynamic row template');
test(strpos($panel, 'pmg-add-media') !== false, 'media picker button');
test(strpos($panel, 'pmg-remove') !== false, 'association removal UI');
test(strpos($panel, 'Video #16') !== false && strpos($panel, 'Image #11') !== false, 'row media labels');
test(strpos($panel, 'id="pmg_autoplay"') !== false && strpos($panel, 'checked="checked"') !== false, 'saved checked controls rendered');
test(substr_count($panel, 'name="') < 200, 'panel form fields stay well under input budget');

$GLOBALS['post'] = (object) array('ID' => 0, 'post_type' => 'pmg_gallery');
ob_start();
PMG_Admin::meta_box();
$newPanel = ob_get_clean();
test(strpos($newPanel, 'Save this gallery to generate its shortcode.') !== false && strpos($newPanel, 'pmg-copy-shortcode') === false, 'unsaved gallery shows save hint');

ob_start();
PMG_Admin::column('pmg_shortcode', 104);
$col = ob_get_clean();
test(strpos($col, '[portare_media_gallery id="104"]') !== false, 'shortcode column');
ob_start();
PMG_Admin::column('pmg_items', 104);
$col = ob_get_clean();
test(trim($col) === '2', 'item count column');

/* Admin assets scoping */
pmg_reset_state();
$GLOBALS['pmg_screen_post_type'] = 'page';
PMG_Admin::assets('post.php');
test(empty($GLOBALS['pmg_enqueued']), 'admin assets excluded on other screens');
$GLOBALS['pmg_screen_post_type'] = 'pmg_gallery';
PMG_Admin::assets('post.php');
test(in_array(array('script', 'pmg-admin'), $GLOBALS['pmg_enqueued'], true), 'admin script enqueued on gallery editor');
test(in_array(array('style', 'pmg-admin'), $GLOBALS['pmg_enqueued'], true), 'admin style enqueued on gallery editor');

/* Post type registration */
PMG::register_post_type();
$args = $GLOBALS['pmg_cpt_args']['pmg_gallery'] ?? null;
test(is_array($args), 'gallery post type registered');
test($args['public'] === false && $args['show_ui'] === true, 'gallery admin-only CPT');
test($args['supports'] === array('title'), 'title support only');
test($args['show_in_rest'] === false && $args['publicly_queryable'] === false, 'not public/no REST');
test($args['menu_icon'] === 'dashicons-format-gallery', 'gallery menu icon');

/* Hooks and meta box registration */
PMG_Admin::meta_boxes();
test(isset($GLOBALS['pmg_meta_boxes']['pmg_gallery_items']), 'meta box registered');
test($GLOBALS['pmg_meta_boxes']['pmg_gallery_items'][1] === 'pmg_gallery', 'meta box on gallery post type');

echo "PASS: $count assertions\n";
