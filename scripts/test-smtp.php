<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli' || !extension_loaded('openssl')) {
    throw new RuntimeException('CLI PHP with OpenSSL is required for SMTP tests.');
}

if (($argv[1] ?? '') === '--server') {
    $context = stream_context_create(['ssl' => ['local_cert' => $argv[2], 'local_pk' => $argv[3]]]);
    $server = stream_socket_server('tcp://127.0.0.1:0', $errno, $error, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $context);
    if ($server === false) throw new RuntimeException('Cannot start test SMTP server.');
    echo stream_socket_get_name($server, false) . "\n";
    flush();
    $client = stream_socket_accept($server, 15);
    if ($client === false) throw new RuntimeException('Test SMTP client did not connect.');
    stream_set_timeout($client, 15);
    $tls = false;
    if (($argv[4] ?? '') === 'smtps') {
        $tls = @stream_socket_enable_crypto($client, true, STREAM_CRYPTO_METHOD_TLS_SERVER) === true;
        if (!$tls) {
            fclose($client);
            fclose($server);
            echo json_encode(['tls' => false, 'authenticated' => false, 'message' => ''], JSON_THROW_ON_ERROR);
            exit;
        }
    }
    fwrite($client, "220 localhost test\r\n");
    $auth = 0;
    $authenticated = false;
    $data = false;
    $message = '';
    while (($line = @fgets($client)) !== false) {
        $command = rtrim($line, "\r\n");
        if ($data) {
            if ($command === '.') {
                fwrite($client, "250 queued\r\n");
                $data = false;
            } else {
                $message .= $line;
            }
        } elseif (str_starts_with($command, 'EHLO ')) {
            $capabilities = ($argv[4] ?? '') === 'no-starttls' ? "250 AUTH LOGIN\r\n" : "250 STARTTLS\r\n";
            fwrite($client, $tls ? "250-localhost\r\n250 AUTH LOGIN\r\n" : "250-localhost\r\n" . $capabilities);
        } elseif ($command === 'STARTTLS') {
            if (($argv[4] ?? '') === 'no-starttls') {
                fwrite($client, "454 TLS unavailable\r\n");
                continue;
            }
            fwrite($client, "220 begin TLS\r\n");
            if (!@stream_socket_enable_crypto($client, true, STREAM_CRYPTO_METHOD_TLS_SERVER)) break;
            $tls = true;
        } elseif ($command === 'AUTH LOGIN' && $tls) {
            $auth = 1;
            fwrite($client, "334 VXNlcm5hbWU6\r\n");
        } elseif ($auth === 1) {
            if ($command !== base64_encode('test-user')) throw new RuntimeException('Unexpected SMTP test username.');
            $auth = 2;
            fwrite($client, "334 UGFzc3dvcmQ6\r\n");
        } elseif ($auth === 2) {
            if ($command !== base64_encode('test-password')) throw new RuntimeException('Unexpected SMTP test password.');
            $auth = 0;
            $authenticated = ($argv[4] ?? '') !== 'reject-auth';
            fwrite($client, $authenticated ? "235 authenticated\r\n" : "535 authentication failed\r\n");
        } elseif ($command === 'MAIL FROM:<sender@example.test>' || $command === 'RCPT TO:<recipient@example.test>') {
            fwrite($client, "250 ok\r\n");
        } elseif ($command === 'DATA') {
            $data = true;
            fwrite($client, "354 send data\r\n");
        } elseif ($command === 'QUIT') {
            fwrite($client, "221 bye\r\n");
            break;
        } else {
            throw new RuntimeException('Unexpected SMTP test command.');
        }
    }
    fclose($client);
    fclose($server);
    echo json_encode(['tls' => $tls, 'authenticated' => $authenticated, 'message' => $message], JSON_THROW_ON_ERROR);
    exit;
}

if (($argv[1] ?? '') === '--client') {
    require __DIR__ . '/../api/vendor/autoload.php';
    require __DIR__ . '/../api/lib/recovery-mail.php';
    $config = [
        'host' => $argv[4], 'port' => (int)$argv[2], 'encryption' => $argv[5],
        'username' => 'test-user', 'password' => 'test-password', 'from_address' => 'sender@example.test',
        'from_name' => 'Zyrion', 'reset_url' => 'https://example.test/zyrion/reset-password',
    ];
    try {
        send_password_reset_email($config, 'recipient@example.test', str_repeat('a', 64), $argv[3]);
        echo 'success';
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Password recovery email delivery failed.') throw $error;
        echo 'delivery-failed';
    }
    exit;
}

$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'zyrion-smtp-' . bin2hex(random_bytes(12));
if (!mkdir($directory, 0700)) throw new RuntimeException('Cannot create SMTP test directory.');
$configFile = $directory . DIRECTORY_SEPARATOR . 'openssl.cnf';
$certFile = $directory . DIRECTORY_SEPARATOR . 'cert.pem';
$keyFile = $directory . DIRECTORY_SEPARATOR . 'key.pem';
$server = null;
$client = null;
try {
    $configText = "[req]\ndistinguished_name=dn\nreq_extensions=v3_req\n[dn]\n"
        . "[v3_req]\nsubjectAltName=DNS:localhost\nbasicConstraints=CA:TRUE\n"
        . "keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\n";
    if (file_put_contents($configFile, $configText) !== strlen($configText)) throw new RuntimeException('Cannot write test config.');
    $options = ['config' => $configFile, 'private_key_bits' => 2048, 'digest_alg' => 'sha256', 'x509_extensions' => 'v3_req'];
    $key = openssl_pkey_new($options);
    if ($key === false) throw new RuntimeException('Cannot create test key.');
    $csr = openssl_csr_new(['commonName' => 'localhost'], $key, $options);
    if ($csr === false) throw new RuntimeException('Cannot create test certificate request.');
    $certificate = openssl_csr_sign($csr, null, $key, 1, $options);
    if ($certificate === false) throw new RuntimeException('Cannot sign test certificate: ' . openssl_error_string());
    if (!openssl_x509_export_to_file($certificate, $certFile)) {
        throw new RuntimeException('Cannot export test certificate: ' . openssl_error_string());
    }
    if (!openssl_pkey_export_to_file($key, $keyFile, null, ['config' => $configFile])) {
        throw new RuntimeException('Cannot export test key: ' . openssl_error_string());
    }
    $extensionDir = (string)ini_get('extension_dir');
    $probe = proc_open([PHP_BINARY, '-r', 'exit(extension_loaded("openssl") ? 0 : 1);'],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $probePipes);
    if (!is_resource($probe)) throw new RuntimeException('Cannot inspect the PHP test configuration.');
    foreach ($probePipes as $pipe) fclose($pipe);
    $base = [PHP_BINARY];
    if (proc_close($probe) !== 0) array_push($base, '-d', 'extension_dir=' . $extensionDir, '-d', 'extension=openssl');
    require __DIR__ . '/../api/vendor/autoload.php';
    require __DIR__ . '/../api/lib/recovery-mail.php';
    $validConfig = [
        'host' => 'localhost', 'port' => 587, 'encryption' => 'starttls',
        'username' => 'test-user', 'password' => 'test-password', 'from_address' => 'sender@example.test',
        'from_name' => 'Zyrion', 'reset_url' => 'https://example.test/zyrion/reset-password',
    ];
    foreach ([
        ['config' => ['encryption' => 'none'], 'token' => str_repeat('a', 64), 'language' => 'en'],
        ['config' => ['reset_url' => 'http://example.test/reset'], 'token' => str_repeat('a', 64), 'language' => 'en'],
        ['config' => ['host' => 'localhost;attacker.test'], 'token' => str_repeat('a', 64), 'language' => 'en'],
        ['config' => [], 'token' => 'invalid', 'language' => 'en'],
        ['config' => [], 'token' => str_repeat('a', 64), 'language' => 'unknown'],
    ] as $invalid) {
        try {
            send_password_reset_email(array_replace($validConfig, $invalid['config']),
                'recipient@example.test', $invalid['token'], $invalid['language']);
            throw new RuntimeException('Invalid SMTP recovery input was accepted.');
        } catch (InvalidArgumentException $error) {
            // Expected.
        }
    }
    $cases = [
        ['trusted' => true, 'host' => 'localhost', 'mode' => 'starttls', 'language' => 'en', 'text' => '60 minutes'],
        ['trusted' => true, 'host' => 'localhost', 'mode' => 'starttls', 'language' => 'hu', 'text' => '60 percig'],
        ['trusted' => true, 'host' => 'localhost', 'mode' => 'smtps', 'language' => 'de', 'text' => '60 Minuten'],
        ['trusted' => false, 'host' => 'localhost', 'mode' => 'starttls', 'language' => 'en', 'text' => ''],
        ['trusted' => true, 'host' => '127.0.0.1', 'mode' => 'starttls', 'language' => 'en', 'text' => ''],
        ['trusted' => true, 'host' => 'localhost', 'mode' => 'starttls', 'serverMode' => 'no-starttls', 'language' => 'en', 'text' => ''],
        ['trusted' => true, 'host' => 'localhost', 'mode' => 'starttls', 'serverMode' => 'reject-auth', 'language' => 'en', 'text' => ''],
    ];
    foreach ($cases as $case) {
        $server = proc_open([...$base, __FILE__, '--server', $certFile, $keyFile, $case['serverMode'] ?? $case['mode']],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $serverPipes);
        if (!is_resource($server)) throw new RuntimeException('Cannot start SMTP test worker.');
        fclose($serverPipes[0]);
        $address = trim((string)fgets($serverPipes[1]));
        if (!preg_match('/\A127\.0\.0\.1:([0-9]+)\z/', $address, $matches)) {
            throw new RuntimeException('Invalid SMTP test address.');
        }
        $clientArgs = $base;
        if ($case['trusted']) array_push($clientArgs, '-d', 'openssl.cafile=' . $certFile);
        array_push($clientArgs, __FILE__, '--client', $matches[1], $case['language'], $case['host'], $case['mode']);
        $client = proc_open($clientArgs, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $clientPipes);
        if (!is_resource($client)) throw new RuntimeException('Cannot start SMTP client worker.');
        fclose($clientPipes[0]);
        $clientOutput = stream_get_contents($clientPipes[1]);
        $clientError = stream_get_contents($clientPipes[2]);
        fclose($clientPipes[1]);
        fclose($clientPipes[2]);
        $clientStatus = proc_close($client);
        $client = null;
        $serverOutput = stream_get_contents($serverPipes[1]);
        $serverError = stream_get_contents($serverPipes[2]);
        fclose($serverPipes[1]);
        fclose($serverPipes[2]);
        $serverStatus = proc_close($server);
        $server = null;
        if ($clientStatus !== 0 || $serverStatus !== 0) {
            throw new RuntimeException('SMTP test worker failed: ' . $clientError . $serverError);
        }
        $result = json_decode($serverOutput, true, 32, JSON_THROW_ON_ERROR);
        if ($case['trusted'] && $case['host'] === 'localhost' && !isset($case['serverMode'])) {
            if ($clientOutput !== 'success' || !$result['tls'] || !$result['authenticated']
                || !str_contains($result['message'], 'https://example.test/zyrion/reset-password#token=' . str_repeat('a', 64))
                || !str_contains($result['message'], $case['text'])) {
                throw new RuntimeException('Trusted SMTP delivery did not contain the expected reset link.');
            }
        } elseif ($clientOutput !== 'delivery-failed' || $result['authenticated'] || $result['message'] !== '') {
            throw new RuntimeException('SMTP accepted an untrusted or mismatched TLS certificate.');
        }
    }
    echo "PASS: localized SMTP over verified TLS; untrusted certificates and TLS downgrade rejected\n";
} finally {
    if (is_resource($client)) {
        proc_terminate($client);
        foreach ($clientPipes as $pipe) {
            if (is_resource($pipe)) fclose($pipe);
        }
        proc_close($client);
    }
    if (is_resource($server)) {
        proc_terminate($server);
        foreach ($serverPipes as $pipe) {
            if (is_resource($pipe)) fclose($pipe);
        }
        proc_close($server);
    }
    foreach ([$configFile, $certFile, $keyFile] as $file) {
        if (is_file($file) && !unlink($file)) throw new RuntimeException('Cannot remove SMTP test file.');
    }
    if (!rmdir($directory)) throw new RuntimeException('Cannot remove SMTP test directory.');
}
