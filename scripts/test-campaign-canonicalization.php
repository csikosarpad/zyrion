<?php

require dirname(__DIR__) . '/api/save-levels.php';

$inputs = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$outputs = [];
foreach ($inputs as $input) {
    $outputs[] = ($argv[1] ?? '') === '--envelopes'
        ? validate_versioned_campaign($input) : canonical_campaign_json($input);
}
echo json_encode($outputs, JSON_THROW_ON_ERROR);
