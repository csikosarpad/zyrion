<?php

declare(strict_types=1);

use PHPMailer\PHPMailer\Exception as MailException;
use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/password-resets.php';

function send_password_reset_email(
    #[SensitiveParameter] array $config,
    #[SensitiveParameter] string $address,
    #[SensitiveParameter] string $token,
    string $language
): void {
    $host = $config['host'] ?? null;
    $port = $config['port'] ?? null;
    $encryption = $config['encryption'] ?? null;
    $username = $config['username'] ?? null;
    $password = $config['password'] ?? null;
    $from = $config['from_address'] ?? null;
    $fromName = $config['from_name'] ?? null;
    $resetUrl = $config['reset_url'] ?? null;
    if (!is_string($host) || strlen($host) > 253
        || !preg_match('/\A[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\z/', $host)
        || !is_int($port) || $port < 1 || $port > 65535
        || !in_array($encryption, ['starttls', 'smtps'], true)
        || !is_string($username) || $username === '' || str_contains($username, 'REPLACE_WITH_')
        || !is_string($password) || $password === '' || str_contains($password, 'REPLACE_WITH_')
        || !is_string($from) || !filter_var($from, FILTER_VALIDATE_EMAIL)
        || !is_string($fromName) || trim($fromName) === '' || preg_match('/[\r\n]/', $fromName)
        || !is_string($resetUrl) || preg_match('/[\x00-\x20\x7f]/', $resetUrl)) {
        throw new InvalidArgumentException('Invalid SMTP configuration.');
    }
    $url = parse_url($resetUrl);
    if (!filter_var($resetUrl, FILTER_VALIDATE_URL) || !is_array($url) || ($url['scheme'] ?? null) !== 'https' || empty($url['host'])
        || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])) {
        throw new InvalidArgumentException('Password reset URL must be a fixed HTTPS URL.');
    }
    if (!filter_var($address, FILTER_VALIDATE_EMAIL) || !preg_match('/\A[0-9a-f]{64}\z/', $token)) {
        throw new InvalidArgumentException('Invalid password reset recipient or token.');
    }
    $messages = [
        'hu' => ['Zyrion jelszó-helyreállítás', "A jelszavad helyreállításához nyisd meg ezt az egyszer használható, %d percig érvényes hivatkozást:\n\n%s\n\nHa nem te kérted, hagyd figyelmen kívül ezt az üzenetet."],
        'en' => ['Zyrion password reset', "To reset your password, open this single-use link within %d minutes:\n\n%s\n\nIf you did not request this, ignore this message."],
        'de' => ['Zyrion Passwort zurücksetzen', "Öffne diesen einmalig verwendbaren Link innerhalb von %d Minuten, um dein Passwort zurückzusetzen:\n\n%s\n\nFalls du dies nicht angefordert hast, ignoriere diese Nachricht."],
    ];
    if (!isset($messages[$language])) throw new InvalidArgumentException('Unsupported email language.');
    if (!class_exists(PHPMailer::class)) throw new RuntimeException('SMTP dependencies are not loaded.');

    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = $host;
    $mail->Port = $port;
    $mail->SMTPSecure = $encryption === 'starttls' ? PHPMailer::ENCRYPTION_STARTTLS : PHPMailer::ENCRYPTION_SMTPS;
    $mail->SMTPAuth = true;
    $mail->Username = $username;
    $mail->Password = $password;
    $mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
    $mail->SMTPDebug = 0;
    $mail->Timeout = 15;
    $mail->getSMTPInstance()->Timelimit = 15;
    $mail->CharSet = 'UTF-8';
    try {
        $mail->setFrom($from, $fromName);
        $mail->addAddress($address);
        $mail->Subject = $messages[$language][0];
        $mail->Body = sprintf($messages[$language][1], intdiv(PASSWORD_RESET_VALID_SECONDS, 60), $resetUrl . '#token=' . $token);
        $mail->send();
    } catch (MailException $error) {
        throw new RuntimeException('Password recovery email delivery failed.', 0, $error);
    }
}
