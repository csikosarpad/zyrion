<?php

declare(strict_types=1);

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    http_response_code(404);
    exit;
}

return [
    'host' => 'smtp.example.com',
    'port' => 587,
    'encryption' => 'starttls',
    'username' => 'REPLACE_WITH_SMTP_USERNAME',
    'password' => 'REPLACE_WITH_SMTP_PASSWORD',
    'from_address' => 'noreply@example.com',
    'from_name' => 'Zyrion',
    'reset_url' => 'https://example.com/zyrion/reset-password',
];
