<?php

namespace App\Support;

/** Order lifecycle: which status can move to which, and which moves put stock back. */
final class OrderStatus
{
    public const AWAITING_PAYMENT = 'awaiting_payment'; // مستني الدفع (card / wallet, pieces reserved)
    public const PENDING = 'pending';       // جديد
    public const CONFIRMED = 'confirmed';   // مؤكد (after the phone call)
    public const PREPARING = 'preparing';   // بيتجهز
    public const SHIPPED = 'shipped';       // اتشحن
    public const DELIVERED = 'delivered';   // اتسلّم
    public const CANCELLED = 'cancelled';   // اتلغى
    public const RETURNED = 'returned';     // مرتجع

    public const ALL = [self::AWAITING_PAYMENT, self::PENDING, self::CONFIRMED, self::PREPARING, self::SHIPPED, self::DELIVERED, self::CANCELLED, self::RETURNED];

    private const NEXT = [
        self::AWAITING_PAYMENT => [self::PENDING, self::CANCELLED],
        self::PENDING => [self::CONFIRMED, self::CANCELLED],
        self::CONFIRMED => [self::PREPARING, self::SHIPPED, self::CANCELLED],
        self::PREPARING => [self::SHIPPED, self::CANCELLED],
        self::SHIPPED => [self::DELIVERED, self::RETURNED],
        self::DELIVERED => [self::RETURNED],
        self::CANCELLED => [],
        self::RETURNED => [],
    ];

    /** @return list<string> */
    public static function next(string $status): array
    {
        return self::NEXT[$status] ?? [];
    }

    public static function canMove(string $from, string $to): bool
    {
        return in_array($to, self::next($from), true);
    }

    /** Moving into these puts the pieces back in stock (and frees the coupon use). */
    public static function restocks(string $to): bool
    {
        return in_array($to, [self::CANCELLED, self::RETURNED], true);
    }
}
