<?php

const MAX_CAMPAIGN_BYTES = 1048576;
const PLAYFIELD_WIDTH = 720;
const MAX_WAVE_COUNT = 40;
const ENEMY_ESCAPE_Y = 1360;
const ENEMY_SPAWN_Y = -60;
const ENEMY_ROW_OFFSET = 65;
const FRAMES_PER_SECOND = 60;
const MAX_FRAME_DELTA = 3;
const SPAWN_GAP = 12;

function respond(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $message;
    exit;
}

function is_list_value(array $value): bool
{
    $index = 0;
    foreach (array_keys($value) as $key) {
        if ($key !== $index) {
            return false;
        }
        $index++;
    }
    return true;
}

function is_record_value($value): bool
{
    return is_array($value) && !is_list_value($value);
}

function is_finite_number($value): bool
{
    return (is_int($value) || is_float($value)) && is_finite((float)$value);
}

function is_integer_number($value): bool
{
    return is_finite_number($value) && floor((float)$value) === (float)$value;
}

function require_record($value, string $path): array
{
    if (!is_record_value($value)) {
        throw new RuntimeException("$path: an object is required.");
    }
    return $value;
}

function require_list($value, string $path): array
{
    if (!is_array($value) || !is_list_value($value)) {
        throw new RuntimeException("$path: an array is required.");
    }
    return $value;
}

function require_localized_text($value, string $path): void
{
    $localized = require_record($value, $path);
    foreach (['hu', 'en', 'de'] as $language) {
        if (!isset($localized[$language]) || !is_string($localized[$language])
            || trim($localized[$language]) === '') {
            throw new RuntimeException("$path.$language: non-empty text is required.");
        }
    }
}

function validate_event_time($value, string $path, float $duration, bool $durationValid, float &$previous): void
{
    if (!is_finite_number($value)) {
        throw new RuntimeException("$path: event time must be a finite number.");
    }
    if ($value < 0) {
        throw new RuntimeException("$path: event time cannot be negative.");
    }
    if ($durationValid && $value >= $duration) {
        throw new RuntimeException("$path: event time must be less than the stage duration.");
    }
    if ($value < $previous) {
        throw new RuntimeException("$path: event times must be in ascending order.");
    }
    $previous = (float)$value;
}

function level_combat_points(array $level): int
{
    $enemy_points = ['scout' => 1, 'fighter' => 2, 'heavy' => 4, 'bomber' => 3, 'turret' => 8,
        'raider' => 2, 'backstabber' => 2, 'hook' => 2];
    $gate_points = ['constant' => 4, 'periodic' => 3];
    $points = (int)ceil((float)$level['bossHealth'] / 100);
    foreach ($level['waves'] as $wave) {
        $points += $enemy_points[$wave['kind']] * $wave['count'];
    }
    foreach ($level['gates'] as $gate) {
        $points += $gate_points[$gate['mode']];
    }
    return $points;
}

function combat_budget_range(int $level_id): array
{
    $reference_budgets = [169, 233, 307, 367];
    $reference_count = count($reference_budgets);
    $baseline = $level_id <= $reference_count
        ? $reference_budgets[$level_id - 1]
        : (int)ceil($reference_budgets[$reference_count - 1] * (1.16 ** ($level_id - $reference_count)));
    return [
        (int)ceil($baseline * 0.85),
        (int)floor($baseline * 1.15),
    ];
}

function validate_event_id(array $event, string $path, string $legacy_id, array &$ids, bool $require_ids): void
{
    if ($require_ids && !array_key_exists('id', $event)) {
        throw new RuntimeException("$path.id: event ID is required.");
    }
    $id = array_key_exists('id', $event) ? $event['id'] : $legacy_id;
    if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,48}$/D', $id)) {
        throw new RuntimeException("$path.id: invalid event ID.");
    }
    if (isset($ids[$id])) {
        throw new RuntimeException("$path.id: duplicate event ID.");
    }
    $ids[$id] = true;
}

function validate_campaign($campaign, bool $require_ids = false): void
{
    if (!is_array($campaign) || !is_list_value($campaign)) {
        throw new RuntimeException('levels: campaign must be a JSON array.');
    }
    if (count($campaign) === 0) {
        throw new RuntimeException('levels: campaign must contain at least one level.');
    }

    $fleets = ['harbor', 'fortress', 'reactor', 'antarctic'];
    $floors = ['industrial', 'crystalline', 'volcanic', 'antarctic'];
    $props = [
        'crate_small', 'crate_medium', 'crate_stack', 'crate_large', 'generator', 'radar_left',
        'bunker', 'platform', 'cargo_crate', 'cooling_tower', 'tank_cluster', 'solar_array',
        'pipe_platform', 'ice_rock', 'ice_cluster', 'ice_spire', 'snow_bank', 'ice_arch',
        'research_station', 'camp_tent', 'communications', 'solar_station', 'cargo_containers',
        'ice_barrier',
    ];
    $structures = ['platform', 'ventRound', 'ventSquare', 'panel', 'arrows'];
    $wave_kinds = ['scout', 'fighter', 'heavy', 'bomber', 'turret', 'raider', 'backstabber', 'hook'];
    $variants = ['dart', 'winged', 'gunship'];
    $spawn_zones = ['left', 'center', 'right', 'full'];
    // Keep profile widths, margins and gap in sync with the game spawn rules.
    $enemy_widths = ['scout' => 56, 'fighter' => 72, 'heavy' => 92, 'bomber' => 96, 'turret' => 76,
        'raider' => 72, 'backstabber' => 68, 'hook' => 68];

    foreach ($campaign as $level_index => $raw_level) {
        $path = "levels[$level_index]";
        $level = require_record($raw_level, $path);
        $expected_id = $level_index + 1;
        if (!isset($level['id']) || !is_integer_number($level['id']) || $level['id'] < 1) {
            throw new RuntimeException("$path.id: a positive integer is required.");
        }
        if ((int)$level['id'] !== $expected_id) {
            throw new RuntimeException("$path.id: expected $expected_id.");
        }
        require_localized_text($level['name'] ?? null, "$path.name");
        require_localized_text($level['biome'] ?? null, "$path.biome");

        if (!isset($level['fleet']) || !in_array($level['fleet'], $fleets, true)) {
            throw new RuntimeException("$path.fleet: unknown fleet.");
        }
        if (!isset($level['accent']) || !is_integer_number($level['accent'])
            || $level['accent'] < 0 || $level['accent'] > 0xffffff) {
            throw new RuntimeException("$path.accent: expected an integer from 0 to 16777215.");
        }
        if (!isset($level['backgroundColor']) || !is_string($level['backgroundColor'])
            || !preg_match('/^#[0-9a-f]{6}$/i', $level['backgroundColor'])) {
            throw new RuntimeException("$path.backgroundColor: expected a six-digit hex color.");
        }

        $duration = $level['duration'] ?? null;
        $duration_valid = is_finite_number($duration) && $duration > 0;
        if (!$duration_valid) {
            throw new RuntimeException("$path.duration: expected a positive finite number.");
        }
        if (!isset($level['bossHealth']) || !is_finite_number($level['bossHealth'])
            || $level['bossHealth'] <= 0) {
            throw new RuntimeException("$path.bossHealth: expected a positive finite number.");
        }

        $terrain = require_record($level['terrain'] ?? null, "$path.terrain");
        if (!isset($terrain['floor']) || !in_array($terrain['floor'], $floors, true)) {
            throw new RuntimeException("$path.terrain.floor: unknown floor.");
        }
        if (!isset($terrain['decorations']) || !in_array($terrain['decorations'], ['clouds', 'props'], true)) {
            throw new RuntimeException("$path.terrain.decorations: expected clouds or props.");
        }
        $terrain_props = require_list($terrain['props'] ?? null, "$path.terrain.props");
        foreach ($terrain_props as $prop_index => $prop) {
            if (!in_array($prop, $props, true)) {
                throw new RuntimeException("$path.terrain.props[$prop_index]: unknown terrain prop.");
            }
        }
        $terrain_structures = require_list($terrain['structures'] ?? null, "$path.terrain.structures");
        foreach ($terrain_structures as $structure_index => $structure) {
            if (!in_array($structure, $structures, true)) {
                throw new RuntimeException("$path.terrain.structures[$structure_index]: unknown structure.");
            }
        }
        if ($terrain['decorations'] === 'clouds'
            && (count($terrain_props) !== 0 || count($terrain_structures) !== 0)) {
            throw new RuntimeException("$path.terrain: clouds mode requires empty props and structures.");
        }
        if ($terrain['decorations'] === 'props') {
            if (count($terrain_props) === 0) {
                throw new RuntimeException("$path.terrain.props: props mode requires at least one prop.");
            }
            if (count($terrain_structures) !== 6) {
                throw new RuntimeException("$path.terrain.structures: props mode requires exactly six structures.");
            }
        }

        $waves = require_list($level['waves'] ?? null, "$path.waves");
        $previous_wave_at = -INF;
        $wave_ids = [];
        foreach ($waves as $wave_index => $raw_wave) {
            $wave_path = "$path.waves[$wave_index]";
            $wave = require_record($raw_wave, $wave_path);
            validate_event_id($wave, $wave_path, "legacy-wave-$wave_index", $wave_ids, $require_ids);
            validate_event_time($wave['at'] ?? null, "$wave_path.at", (float)$duration, true, $previous_wave_at);
            if (!isset($wave['count']) || !is_integer_number($wave['count'])
                || $wave['count'] < 1 || $wave['count'] > MAX_WAVE_COUNT) {
                throw new RuntimeException("$wave_path.count: expected an integer from 1 to " . MAX_WAVE_COUNT . '.');
            }
            if (!isset($wave['kind']) || !in_array($wave['kind'], $wave_kinds, true)) {
                throw new RuntimeException("$wave_path.kind: unknown wave kind.");
            }
            if (array_key_exists('variant', $wave)) {
                $valid_variant = $level['fleet'] === 'reactor'
                    && in_array($wave['variant'], $variants, true)
                    && (($wave['variant'] === 'dart' && $wave['kind'] === 'scout')
                        || (in_array($wave['variant'], ['winged', 'gunship'], true)
                            && $wave['kind'] === 'fighter'));
                if (!$valid_variant) {
                    throw new RuntimeException("$wave_path.variant: variant does not match this fleet and enemy kind.");
                }
            }
            if (array_key_exists('zone', $wave)) {
                if (!in_array($wave['zone'], $spawn_zones, true)) {
                    throw new RuntimeException("$wave_path.zone: unknown spawn zone.");
                }
                $zone = $wave['zone'];
                $width = $enemy_widths[$wave['kind']];
                $spawn_margin = $wave['kind'] === 'turret' ? 150 : 70;
                $start = $zone === 'center' ? PLAYFIELD_WIDTH / 3 : ($zone === 'right' ? 2 * PLAYFIELD_WIDTH / 3 : 0);
                $end = $zone === 'left' ? PLAYFIELD_WIDTH / 3 : ($zone === 'center' ? 2 * PLAYFIELD_WIDTH / 3 : PLAYFIELD_WIDTH);
                $span = ($wave['count'] - 1) * ($width + SPAWN_GAP);
                $min = max($start + $width / 2, $spawn_margin);
                $max = min($end - $width / 2 - $span, PLAYFIELD_WIDTH - $spawn_margin - $span);
                if ($max <= $min) {
                    throw new RuntimeException("$wave_path.zone: wave does not fit the spawn zone with room for random placement.");
                }
            }
        }
        $enemy_speeds = ['scout' => 3.5, 'fighter' => 2.5, 'heavy' => 1.9, 'bomber' => 1.8, 'turret' => 1.3];
        $active_until = [];
        // Keep the frame margins and movement constants in sync with the game validator.
        $margin = 2 * MAX_FRAME_DELTA / FRAMES_PER_SECOND;
        foreach ($waves as $wave_index => $wave) {
            $at = (float)$wave['at'];
            $active_until = array_filter($active_until, static fn($until) => $until >= $at);
            if (count($active_until) + $wave['count'] > MAX_WAVE_COUNT) {
                throw new RuntimeException("$path.waves[$wave_index]: overlapping waves may exceed "
                    . MAX_WAVE_COUNT . ' active enemies.');
            }
            for ($i = 0; $i < $wave['count']; $i++) {
                $spawn_y = ENEMY_SPAWN_Y - ($i % 2) * ENEMY_ROW_OFFSET;
                $travel_time = $wave['kind'] === 'hook' ? INF
                    : (in_array($wave['kind'], ['raider', 'backstabber'], true)
                        ? 10 : (ENEMY_ESCAPE_Y - $spawn_y) / $enemy_speeds[$wave['kind']] / FRAMES_PER_SECOND);
                $active_until[] = $at + $travel_time + $margin;
            }
        }

        $gates = require_list($level['gates'] ?? null, "$path.gates");
        $previous_gate_at = -INF;
        $gate_ids = [];
        foreach ($gates as $gate_index => $raw_gate) {
            $gate_path = "$path.gates[$gate_index]";
            $gate = require_record($raw_gate, $gate_path);
            validate_event_id($gate, $gate_path, "legacy-gate-$gate_index", $gate_ids, $require_ids);
            validate_event_time($gate['at'] ?? null, "$gate_path.at", (float)$duration, true, $previous_gate_at);
            if (!isset($gate['mode']) || !in_array($gate['mode'], ['constant', 'periodic'], true)) {
                throw new RuntimeException("$gate_path.mode: expected constant or periodic.");
            }
            if (!isset($gate['left']) || !is_finite_number($gate['left']) || $gate['left'] < 32) {
                throw new RuntimeException("$gate_path.left: expected a number of at least 32.");
            }
            if (!isset($gate['right']) || !is_finite_number($gate['right'])
                || $gate['right'] > PLAYFIELD_WIDTH - 32 || $gate['right'] <= $gate['left']) {
                throw new RuntimeException("$gate_path.right: must be greater than left and at most "
                    . (PLAYFIELD_WIDTH - 32) . '.');
            }
            if ($gate['mode'] === 'constant'
                && $gate['right'] - $gate['left'] + 68 > PLAYFIELD_WIDTH * 0.6) {
                throw new RuntimeException("$gate_path.right: constant gate leaves no safe route.");
            }
        }

        $combat_points = level_combat_points($level);
        $combat_range = combat_budget_range($expected_id);
        $minimum_combat_points = $combat_range[0];
        $maximum_combat_points = $combat_range[1];
        if ($combat_points < $minimum_combat_points) {
            throw new RuntimeException(
                "$path.combatBudget: $combat_points points is below the minimum of $minimum_combat_points."
            );
        }
        if ($combat_points > $maximum_combat_points) {
            throw new RuntimeException(
                "$path.combatBudget: $combat_points points exceeds the maximum of $maximum_combat_points."
            );
        }
    }
}

// The JSON is decoded first; this scanner only locates values in a valid object.
function json_string_end(string $json, int $start): int
{
    $length = strlen($json);
    for ($i = $start + 1; $i < $length; $i++) {
        if ($json[$i] === '\\') {
            $i++;
        } elseif ($json[$i] === '"') {
            return $i + 1;
        }
    }
    throw new RuntimeException('Invalid JSON string.');
}

function json_value_end(string $json, int $start): int
{
    $first = $json[$start];
    if ($first === '"') {
        return json_string_end($json, $start);
    }
    $length = strlen($json);
    if ($first === '{' || $first === '[') {
        $depth = 1;
        for ($i = $start + 1; $i < $length; $i++) {
            $char = $json[$i];
            if ($char === '"') {
                $i = json_string_end($json, $i) - 1;
            } elseif ($char === '{' || $char === '[') {
                $depth++;
            } elseif ($char === '}' || $char === ']') {
                if (--$depth === 0) {
                    return $i + 1;
                }
            }
        }
        throw new RuntimeException('Invalid JSON value.');
    }
    for ($i = $start; $i < $length; $i++) {
        if (strpos(",}] \t\r\n", $json[$i]) !== false) {
            return $i;
        }
    }
    return $length;
}

function json_object_values(string $json): array
{
    $length = strlen($json);
    $i = 1;
    $values = [];
    while ($i < $length) {
        while ($i < $length && strpos(" \t\r\n", $json[$i]) !== false) {
            $i++;
        }
        if ($json[$i] === '}') {
            break;
        }
        $key_end = json_string_end($json, $i);
        $key = json_decode(substr($json, $i, $key_end - $i), true, 512, JSON_THROW_ON_ERROR);
        $indexed_key = ':' . $key;
        if (array_key_exists($indexed_key, $values)) {
            throw new RuntimeException("Duplicate JSON object key: $key.");
        }
        $i = $key_end;
        while (strpos(" \t\r\n", $json[$i]) !== false) {
            $i++;
        }
        $i++; // colon
        while (strpos(" \t\r\n", $json[$i]) !== false) {
            $i++;
        }
        $end = json_value_end($json, $i);
        $values[$indexed_key] = substr($json, $i, $end - $i);
        $i = $end;
        while (strpos(" \t\r\n", $json[$i]) !== false) {
            $i++;
        }
        if ($json[$i] === ',') {
            $i++;
        }
    }
    return $values;
}

function load_campaign_canonicalizer(): void
{
    $autoload = getenv('ZYRION_COMPOSER_AUTOLOAD');
    if ($autoload === false || $autoload === '') {
        $autoload = __DIR__ . '/vendor/autoload.php';
    }
    if (!is_file($autoload) || !extension_loaded('mbstring')) {
        throw new LogicException('Campaign canonicalization dependencies are unavailable.');
    }
    require_once $autoload;
    if (!class_exists(\Accredify\JsonCanonicalize\JCS::class)) {
        throw new LogicException('Campaign canonicalization dependencies are unavailable.');
    }
}

function canonical_campaign_json(string $json): string
{
    load_campaign_canonicalizer();
    return (new \Accredify\JsonCanonicalize\JCS())->canonicalize($json);
}

function validate_versioned_campaign(string $body): string
{
    $envelope = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    $json = ltrim($body, " \t\r\n");
    if ($json === '' || $json[0] !== '{') {
        throw new RuntimeException('Campaign envelope must be an object.');
    }
    $values = json_object_values($json);
    if (count(array_diff(array_keys($values), [':meta', ':levels'])) > 0) {
        throw new RuntimeException('campaign: unexpected property.');
    }
    if (!isset($values[':meta']) || $values[':meta'][0] !== '{') {
        throw new RuntimeException('meta: an object is required.');
    }
    // Reject ambiguous metadata, including keys that are equivalent after JSON unescaping.
    $meta_values = json_object_values($values[':meta']);
    if (count(array_diff(array_keys($meta_values), [
        ':schemaVersion', ':editorVersion', ':generatedBy', ':validatedAt', ':contentHash',
    ])) > 0) {
        throw new RuntimeException('meta: unexpected property.');
    }
    $meta = $envelope['meta'];
    if (!isset($meta['schemaVersion']) || !is_integer_number($meta['schemaVersion'])
        || (int)$meta['schemaVersion'] !== 1) {
        throw new RuntimeException('meta.schemaVersion: expected 1.');
    }
    if (!isset($meta['editorVersion']) || !is_string($meta['editorVersion'])
        || preg_match('/(*UCP)^[\s\x{FEFF}]*$/uD', $meta['editorVersion'])) {
        throw new RuntimeException('meta.editorVersion: non-empty text is required.');
    }
    if (($meta['generatedBy'] ?? null) !== 'Zyrion Level Editor') {
        throw new RuntimeException('meta.generatedBy: expected Zyrion Level Editor.');
    }
    $date = $meta['validatedAt'] ?? null;
    if (!is_string($date)
        || !preg_match('/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/D', $date, $parts)
        || !checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1])
        || (int)$parts[4] > 23 || (int)$parts[5] > 59 || (int)$parts[6] > 59) {
        throw new RuntimeException('meta.validatedAt: a valid ISO8601 UTC timestamp is required.');
    }
    $hash = $meta['contentHash'] ?? null;
    if (!is_string($hash) || !preg_match('/^sha256:[0-9a-f]{64}$/D', $hash)) {
        throw new RuntimeException('meta.contentHash: expected a lowercase SHA-256 digest.');
    }
    if (!isset($values[':levels']) || $values[':levels'][0] !== '[') {
        throw new RuntimeException('levels: campaign must be a JSON array.');
    }
    $levels = canonical_campaign_json($values[':levels']);
    if (!hash_equals($hash, 'sha256:' . hash('sha256', $levels))) {
        throw new RuntimeException('meta.contentHash: digest does not match levels.');
    }
    validate_campaign($envelope['levels'], true);
    return $levels;
}

class CampaignConflict extends RuntimeException
{
}

function validate_campaign_base($base): string
{
    if (!is_string($base) || !preg_match('/^sha256:[0-9a-f]{64}$/D', $base)) {
        throw new RuntimeException('X-Campaign-Base: expected a lowercase SHA-256 digest.');
    }
    return $base;
}

function save_campaign_body(
    string $levels_file,
    string $body,
    string $base,
    ?PDO $archive_db = null,
    bool $archive_only = false
): void
{
    if ($archive_only && $archive_db === null) {
        throw new LogicException('An archive connection is required.');
    }
    $lock = fopen($levels_file . '.lock', 'c');
    if ($lock === false) {
        throw new RuntimeException('Could not open the campaign lock file.');
    }
    try {
        if (!flock($lock, LOCK_EX)) {
            throw new RuntimeException('Could not lock the campaign file.');
        }
        try {
            if (!is_file($levels_file) || !is_writable($levels_file)) {
                throw new RuntimeException('The campaign file is missing or not writable.');
            }
            $current_hash = hash_file('sha256', $levels_file);
            if ($current_hash === false) {
                throw new RuntimeException('Could not read the current campaign file.');
            }
            if (!hash_equals($base, 'sha256:' . $current_hash)) {
                throw new CampaignConflict('Campaign changed since it was loaded. Reload before saving.');
            }
            if ($archive_only && !hash_equals($current_hash, hash('sha256', $body))) {
                throw new CampaignConflict('Campaign changed since it was loaded. Reload before saving.');
            }

            if ($archive_db !== null) {
                require_once __DIR__ . '/lib/campaign-archive.php';
                $current = file_get_contents($levels_file);
                if ($current === false) {
                    throw new RuntimeException('Could not read the current campaign.');
                }
                if ($archive_db->inTransaction()) {
                    throw new LogicException('Campaign archival requires its own transaction.');
                }
                $archive_db->beginTransaction();
                try {
                    archive_campaign($archive_db, $current);
                    archive_campaign($archive_db, $body);
                    $archive_db->commit();
                } catch (Throwable $error) {
                    if ($archive_db->inTransaction()) $archive_db->rollBack();
                    throw $error;
                }
            }
            if ($archive_only) return;

            $backup_file = $levels_file . '.bak';
            $permissions = fileperms($levels_file);
            $mode = $permissions === false ? 0644 : ($permissions & 0777);
            $backup_temp = tempnam(dirname($levels_file), '.levels-backup-');
            if ($backup_temp === false) {
                throw new RuntimeException('Could not create a temporary backup file.');
            }
            if (!copy($levels_file, $backup_temp)) {
                unlink($backup_temp);
                throw new RuntimeException('Could not create the campaign backup.');
            }
            chmod($backup_temp, $mode);
            if (!rename($backup_temp, $backup_file)) {
                unlink($backup_temp);
                throw new RuntimeException('Could not install the campaign backup.');
            }

            $campaign_temp = tempnam(dirname($levels_file), '.levels-save-');
            if ($campaign_temp === false) {
                throw new RuntimeException('Could not create a temporary campaign file.');
            }
            $written = file_put_contents($campaign_temp, $body, LOCK_EX);
            if ($written !== strlen($body)) {
                unlink($campaign_temp);
                throw new RuntimeException('Could not write the complete campaign file.');
            }
            chmod($campaign_temp, $mode);
            if (!rename($campaign_temp, $levels_file)) {
                unlink($campaign_temp);
                throw new RuntimeException('Could not replace the campaign file.');
            }
        } finally {
            if (!flock($lock, LOCK_UN)) {
                throw new RuntimeException('Could not release the campaign lock.');
            }
        }
    } finally {
        fclose($lock);
    }
}

function request_authorization_header(): string
{
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        return (string)$_SERVER['HTTP_AUTHORIZATION'];
    }
    if (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        return (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strcasecmp($name, 'Authorization') === 0) {
                return (string)$value;
            }
        }
    }
    return '';
}

function origin_matches_request_host(): bool
{
    if (!isset($_SERVER['HTTP_ORIGIN'])) {
        return true;
    }
    $origin = parse_url((string)$_SERVER['HTTP_ORIGIN']);
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if (!is_array($origin) || !isset($origin['host']) || $host === '') {
        return false;
    }
    $authority = $origin['host'];
    if (isset($origin['port'])) {
        $authority .= ':' . $origin['port'];
    }
    return strcasecmp($authority, $host) === 0;
}

function request_is_https(): bool
{
    $https = strtolower((string)($_SERVER['HTTPS'] ?? ''));
    return ($https !== '' && $https !== 'off' && $https !== '0')
        || (int)($_SERVER['SERVER_PORT'] ?? 0) === 443;
}

function open_campaign_archive_database(#[SensitiveParameter] array $config, string $document_root): ?PDO
{
    $path = $config['campaign_archive_config'] ?? null;
    if ($path === null) return null;
    if (!is_string($path) || $path === '') {
        throw new RuntimeException('Invalid campaign archive configuration.');
    }
    $file = realpath($path);
    $root = realpath($document_root);
    if ($file === false || $root === false || !is_file($file)) {
        throw new RuntimeException('Campaign archive configuration is unavailable.');
    }
    $rootPrefix = rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (DIRECTORY_SEPARATOR === '\\') {
        $file = strtolower($file);
        $rootPrefix = strtolower($rootPrefix);
    }
    if (str_starts_with($file, $rootPrefix)) {
        throw new RuntimeException('Campaign archive configuration must be outside the web root.');
    }
    $database_config = require $file;
    if (!is_array($database_config)) {
        throw new RuntimeException('Invalid campaign archive configuration.');
    }
    require_once __DIR__ . '/lib/database.php';
    return open_database($database_config);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) {
    return;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'POST' && $method !== 'GET') {
    header('Allow: GET, POST');
    respond(405, 'Only GET and POST are supported.');
}
if (!request_is_https()) {
    respond(400, 'HTTPS is required for editor saves.');
}
if (!origin_matches_request_host()) {
    respond(403, 'Same-origin requests only.');
}
if ($method === 'POST' && !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, 'Content-Type must be application/json.');
}
if (isset($_SERVER['CONTENT_LENGTH']) && (int)$_SERVER['CONTENT_LENGTH'] > MAX_CAMPAIGN_BYTES) {
    respond(413, 'Campaign JSON exceeds the 1 MiB limit.');
}

$config_file = __DIR__ . '/config.php';
if (!is_file($config_file)) {
    respond(503, 'Online editor is not configured. Install api/config.php.');
}
$config = require $config_file;
$configured_token = is_array($config) ? ($config['token'] ?? null) : null;
if (!is_string($configured_token) || strlen($configured_token) < 32
    || strpos($configured_token, 'REPLACE_WITH_RANDOM_TOKEN') !== false) {
    respond(503, 'Online editor token is not configured securely.');
}

$authorization = request_authorization_header();
if (!preg_match('/^Bearer\s+(.+)$/i', trim($authorization), $matches)
    || !hash_equals($configured_token, trim($matches[1]))) {
    respond(401, 'A valid editor token is required.');
}

if ($method === 'GET') {
    try {
        load_campaign_canonicalizer();
    } catch (LogicException $error) {
        error_log('Zyrion campaign canonicalization dependencies are unavailable.');
        respond(503, 'Campaign validation is unavailable.');
    }
    try {
        $archive_db = open_campaign_archive_database($config, (string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
        if ($archive_db === null) respond(503, 'Campaign archive is not configured.');
        $archive_db->query('SELECT content_hash FROM zyrion_campaign_archive LIMIT 0');
    } catch (Throwable $error) {
        error_log('Zyrion campaign archive is unavailable.');
        respond(503, 'Campaign archive is unavailable.');
    }
    header('X-Campaign-Archive: required');
    respond(200, 'Campaign archive is available.');
}

try {
    $base = validate_campaign_base($_SERVER['HTTP_X_CAMPAIGN_BASE'] ?? null);
} catch (RuntimeException $error) {
    respond(400, $error->getMessage());
}

$body = file_get_contents('php://input');
if ($body === false) {
    respond(400, 'Could not read the request body.');
}
if (strlen($body) > MAX_CAMPAIGN_BYTES) {
    respond(413, 'Campaign JSON exceeds the 1 MiB limit.');
}

try {
    validate_versioned_campaign($body);
} catch (JsonException $error) {
    respond(400, 'Invalid JSON: ' . $error->getMessage());
} catch (LogicException $error) {
    error_log('Zyrion campaign canonicalization dependencies are unavailable.');
    respond(503, 'Campaign validation is unavailable.');
} catch (RuntimeException $error) {
    respond(422, $error->getMessage());
}

try {
    $archive_db = open_campaign_archive_database($config, (string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
    if (isset($_SERVER['HTTP_X_REQUIRE_CAMPAIGN_ARCHIVE'])) {
        if ($_SERVER['HTTP_X_REQUIRE_CAMPAIGN_ARCHIVE'] !== '1') {
            respond(400, 'Invalid campaign archive requirement.');
        }
        if ($archive_db === null) respond(503, 'Campaign archive is not configured.');
    }
    $archive_only = isset($_SERVER['HTTP_X_CAMPAIGN_ARCHIVE_ONLY']);
    if ($archive_only && $_SERVER['HTTP_X_CAMPAIGN_ARCHIVE_ONLY'] !== '1') {
        respond(400, 'Invalid campaign archive operation.');
    }
    if ($archive_only && $archive_db === null) respond(503, 'Campaign archive is not configured.');
} catch (Throwable $error) {
    error_log('Zyrion campaign archive configuration is unavailable.');
    respond(503, 'Campaign archive is unavailable.');
}

try {
    save_campaign_body(dirname(__DIR__) . '/levels.json', $body, $base, $archive_db, $archive_only);
} catch (CampaignConflict $error) {
    respond(409, $error->getMessage());
} catch (Throwable $error) {
    if ($archive_db === null) {
        error_log('Zyrion campaign save failed: ' . $error->getMessage());
    } else {
        error_log('Zyrion campaign save failed with archival enabled.');
    }
    respond(500, 'Campaign save failed. Check the PHP server log.');
}

respond(200, $archive_only ? 'Current campaign archived.' : 'Campaign saved; previous version: levels.json.bak.');
