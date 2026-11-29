<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Where the rest of the app lives. Locally it's the parent folder; on shared hosting (Hostinger)
// only this "public" folder sits in the website folder and the app is in "nodra-app" next to it.
$base = null;
// Hostinger: subdomain folder = ~/domains/<domain>/public_html/<sub>, app = ~/nodra-app (home folder)
$candidates = [__DIR__.'/..', __DIR__.'/../nodra-app', __DIR__.'/../../nodra-app', __DIR__.'/../../../../nodra-app'];
if (($home = getenv('HOME')) !== false) {
    $candidates[] = $home.'/nodra-app';
}
foreach ($candidates as $candidate) {
    if (file_exists($candidate.'/vendor/autoload.php')) {
        $base = realpath($candidate);
        break;
    }
}
if ($base === null) {
    http_response_code(500);
    exit('App folder not found: upload "nodra-app" next to the website folder.');
}

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = $base.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require $base.'/vendor/autoload.php';

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once $base.'/bootstrap/app.php';

// Uploads and the built React app are in THIS folder, wherever it is.
// Remember it for artisan / cron / cached config (read in bootstrap/app.php).
$app->usePublicPath(__DIR__);
$marker = $base.'/storage/app/.public_path';
if (! is_file($marker) || trim((string) file_get_contents($marker)) !== __DIR__) {
    @file_put_contents($marker, __DIR__);
    // a config cached before this folder was known points uploads elsewhere: drop it
    @unlink($base.'/bootstrap/cache/config.php');
}

$app->handleRequest(Request::capture());
