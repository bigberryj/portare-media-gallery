<?php
/**
 * Generates tests/fixtures/gallery.html from the real PMG renderer using local
 * fixture media and a Blocksy-like fixed header. Run: php tests/render-fixture.php
 */
require __DIR__ . '/../qa/wp-stubs.php';
require __DIR__ . '/../includes/class-pmg.php';

pmg_reset_state();
$GLOBALS['pmg_galleries'][104]['title'] = 'Portare Media Gallery Fixture';
for ($i = 1; $i <= 5; $i++) {
    $id = 10 + $i;
    $GLOBALS['pmg_media'][$id] = array(
        'kind' => 'image',
        'url' => 'media/photo-' . $i . '.svg',
        'width' => 1600,
        'height' => 1000,
        'mime' => 'image/jpeg',
        'alt' => 'Fixture photo ' . $i,
        'srcset' => '',
        'sizes' => '',
    );
}
$GLOBALS['pmg_media'][16] = array(
    'kind' => 'video',
    'url' => 'media/clip.mp4',
    'width' => 640,
    'height' => 360,
    'mime' => 'video/mp4',
    'alt' => '',
);
$GLOBALS['pmg_meta'][104]['_pmg_config'] = array('autoplay' => 0, 'interval' => 5, 'main_arrows' => 1, 'thumb_arrows' => 1, 'captions' => 1);
$GLOBALS['pmg_meta'][104]['_pmg_items'] = array(
    array('id' => 11, 'caption' => "Maple Grain Style Portare at Four Seasons\nResidences Whistler, BC", 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 12, 'caption' => 'Walnut grain table', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 13, 'caption' => 'Lakeside setting', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 14, 'caption' => 'Forest installation', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 15, 'caption' => 'Fifth image', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'cover', 'fit_background' => 'blur'),
    array('id' => 16, 'caption' => 'Walkthrough video', 'x' => 50, 'y' => 50, 'zoom' => 100, 'fit' => 'contain', 'fit_background' => 'blur'),
);

$gallery = PMG::render(104);
$escape = static function ($value) { return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8'); };
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Portare Media Gallery Fixture</title>
<link rel="stylesheet" href="../../assets/media-gallery.css">
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; font-family: system-ui, sans-serif; }
  header.ct-header { position: fixed; top: 0; left: 0; right: 0; z-index: 50; }
  header.ct-header .ct-sticky-container > [data-sticky] { height: 80px; background: #333; }
  main#main { max-width: 1200px; margin: 0 auto; padding: 108px 24px 80px; }
  .fixture-gallery { max-width: 1100px; margin: 0 auto; }
  .spacer { height: 1400px; }
</style>
</head>
<body>
<header class="ct-header"><div class="ct-sticky-container"><div data-sticky data-row></div></div></header>
<main id="main">
  <section id="gallery-section" class="fixture-gallery">
    <?php echo $gallery; ?>
  </section>
  <div class="spacer"></div>
</main>
<script src="../../assets/viewport.js"></script>
<script src="../../assets/media-gallery.js"></script>
</body>
</html>
