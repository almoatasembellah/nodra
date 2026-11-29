<?php

namespace App\Payments;

/**
 * Paymob "transaction" HMAC (SHA-512): the values of these fields, in this exact
 * order, concatenated, signed with the HMAC secret from the Paymob dashboard.
 * Works for both the server callback (nested JSON "obj") and the browser
 * redirect (flat query string with "order" and "source_data.pan" keys).
 */
final class PaymobHmac
{
    public const FIELDS = [
        'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id',
        'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment',
        'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type',
        'source_data.type', 'success',
    ];

    /** @param array $tx the transaction object (callback "obj") or the flat redirect query */
    public static function sign(array $tx, string $secret): string
    {
        $concat = '';
        foreach (self::FIELDS as $field) {
            $concat .= self::stringify(self::value($tx, $field));
        }

        return hash_hmac('sha512', $concat, $secret);
    }

    public static function verify(array $tx, ?string $hmac, ?string $secret): bool
    {
        if (! $secret || ! $hmac) {
            return false;
        }

        return hash_equals(self::sign($tx, $secret), strtolower($hmac));
    }

    private static function value(array $tx, string $field): mixed
    {
        // flat redirect keys first ("source_data.pan"), then nested ("source_data" => ["pan" => …])
        if (array_key_exists($field, $tx)) {
            return $tx[$field];
        }
        // PHP turns dots in query-string keys into underscores: "source_data.pan" arrives as "source_data_pan"
        $underscored = str_replace('.', '_', $field);
        if ($field !== 'order.id' && array_key_exists($underscored, $tx)) {
            return $tx[$underscored];
        }
        if ($field === 'order.id') {
            $order = $tx['order'] ?? null;

            return is_array($order) ? ($order['id'] ?? '') : ($order ?? '');
        }

        return data_get($tx, $field, '');
    }

    private static function stringify(mixed $v): string
    {
        return match (true) {
            is_bool($v) => $v ? 'true' : 'false',
            $v === null => '',
            default => (string) $v,
        };
    }
}
