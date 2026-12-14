<?php

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    http_response_code(404);
    exit;
}

return [
    'token' => 'REPLACE_WITH_RANDOM_TOKEN',
    // Set to an absolute, private database configuration path only after the archive is ready.
    'campaign_archive_config' => null,
];
