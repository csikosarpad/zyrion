<?php

declare(strict_types=1);

function rate_limit_ip(#[SensitiveParameter] string $ip): string
{
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        throw new InvalidArgumentException('A valid client IP is required.');
    }
    $address = inet_pton($ip);
    if ($address === false) throw new InvalidArgumentException('A valid client IP is required.');
    if (strlen($address) === 16 && substr($address, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        return substr($address, 12);
    }
    return $address;
}
