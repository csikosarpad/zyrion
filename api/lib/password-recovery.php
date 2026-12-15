<?php

declare(strict_types=1);

require_once __DIR__ . '/password-reset-limits.php';
require_once __DIR__ . '/password-resets.php';

/**
 * Returns delivery details for internal use only; callers must not expose them.
 * Delivery must take place after this function commits.
 */
function prepare_password_recovery(
    PDO $db,
    #[SensitiveParameter] string $email,
    #[SensitiveParameter] string $ip,
    #[SensitiveParameter] string $rateLimitKey
): ?array {
    if ($db->inTransaction()) throw new LogicException('Password recovery requires its own transaction.');
    purge_password_reset_limits($db);
    $db->beginTransaction();
    try {
        $limit = record_password_reset_request($db, $email, $ip, $rateLimitKey);
        $delivery = null;
        if ($limit['status'] === 'allowed') {
            try {
                $emailKey = normalize_account_email($email);
            } catch (InvalidArgumentException $error) {
                $emailKey = null;
            }
            if ($emailKey !== null) {
                $find = $db->prepare('SELECT id FROM zyrion_accounts WHERE email_key = ?');
                $find->execute([$emailKey]);
                $accountId = $find->fetchColumn();
                if ($accountId !== false) {
                    $lock = $db->prepare('SELECT email FROM zyrion_accounts WHERE id = ? AND email_key = ? FOR UPDATE');
                    $lock->execute([(string)$accountId, $emailKey]);
                    $address = $lock->fetchColumn();
                    if ($address !== false) {
                        $delivery = [
                            'email' => $address,
                            'token' => create_password_reset($db, (string)$accountId),
                        ];
                    }
                }
            }
        }
        $db->commit();
        return $delivery;
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }
}
