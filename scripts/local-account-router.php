<?php

declare(strict_types=1);

if (parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) !== '/api/local-account.php') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../api/local-account.php';
