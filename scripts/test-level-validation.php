<?php

require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'save-levels.php';

$input = stream_get_contents(STDIN);
if ($input === false) {
    throw new RuntimeException('Could not read the validation fixtures.');
}
$campaigns = json_decode($input, true, 512, JSON_THROW_ON_ERROR);
$results = [];
foreach ($campaigns as $campaign) {
    try {
        validate_campaign($campaign, true);
        $results[] = null;
    } catch (RuntimeException $error) {
        $results[] = $error->getMessage();
    }
}
echo json_encode($results, JSON_THROW_ON_ERROR);
