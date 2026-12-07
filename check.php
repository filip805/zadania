<?php
// Diagnostyka: otwórz http://localhost/drivedesk/check.php
header('Content-Type: text/html; charset=utf-8');
$dataDir = __DIR__ . '/data';
$rows = [
    ['Wersja PHP', PHP_VERSION, version_compare(PHP_VERSION, '8.1.0', '>=')],
    ['Rozszerzenie pdo_sqlite', extension_loaded('pdo_sqlite') ? 'włączone' : 'WYŁĄCZONE', extension_loaded('pdo_sqlite')],
    ['Folder data/ istnieje', $dataDir, is_dir($dataDir)],
    ['Folder data/ zapisywalny', '', is_writable($dataDir)],
    ['Folder uploads/cars/ zapisywalny (zdjęcia aut)', __DIR__ . '/uploads/cars', is_dir(__DIR__ . '/uploads/cars') ? is_writable(__DIR__ . '/uploads/cars') : is_writable(__DIR__)],
    ['Rozszerzenie fileinfo/GD (odczyt obrazów)', function_exists('getimagesize') ? 'getimagesize dostępne' : 'BRAK', function_exists('getimagesize')],
    ['Limit uploadu (upload_max_filesize)', ini_get('upload_max_filesize') . ' / post_max_size ' . ini_get('post_max_size'), true],
    ['Plik api/index.php', __DIR__ . '/api/index.php', is_file(__DIR__ . '/api/index.php')],
    ['Plik index.html', __DIR__ . '/index.html', is_file(__DIR__ . '/index.html')],
];
echo '<!DOCTYPE html><meta charset="utf-8"><title>DriveDesk — diagnostyka</title><body style="font:15px system-ui;margin:30px"><h1>DriveDesk — diagnostyka</h1><table cellpadding="8">';
foreach ($rows as [$name, $info, $ok]) {
    echo '<tr><td>' . ($ok ? '✅' : '❌') . '</td><td>' . htmlspecialchars($name) . '</td><td>' . htmlspecialchars((string)$info) . '</td></tr>';
}
echo '</table><p>Jeśli wszystko jest ✅, otwórz <a href="index.html">index.html</a>.</p>';
