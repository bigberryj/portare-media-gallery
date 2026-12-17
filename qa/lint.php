<?php
/** Runs php -l on every PHP file in the plugin. Usage: php qa/lint.php */
$root = dirname(__DIR__);
$iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
$checked = 0;
$failed = 0;
foreach ($iterator as $file) {
    if ($file->getExtension() !== 'php') { continue; }
    $path = $file->getPathname();
    if (strpos($path, '/node_modules/') !== false) { continue; }
    $checked++;
    $output = array();
    $code = 0;
    exec('php -l ' . escapeshellarg($path) . ' 2>&1', $output, $code);
    if ($code !== 0) {
        $failed++;
        fwrite(STDERR, implode("\n", $output) . "\n");
    }
}
echo "Linted $checked PHP files; failures: $failed\n";
exit($failed ? 1 : 0);
