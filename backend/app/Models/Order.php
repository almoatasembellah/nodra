<?php

namespace App\Models;

use App\Support\OrderStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $fillable = [
        'number', 'access_token', 'user_id', 'customer_name', 'phone', 'alt_phone', 'email',
        'governorate_id', 'governorate_name', 'city', 'address', 'notes', 'admin_note',
        'subtotal', 'discount', 'bundle_discount', 'shipping_fee', 'total', 'coupon_id', 'coupon_code',
        'payment_method', 'payment_status', 'payment_due_at', 'paid_at', 'status', 'locale', 'ip', 'placed_at',
    ];

    protected $hidden = ['access_token', 'ip'];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'bundle_discount' => 'decimal:2',
            'shipping_fee' => 'decimal:2',
            'total' => 'decimal:2',
            'placed_at' => 'datetime',
            'payment_due_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function history(): HasMany
    {
        return $this->hasMany(OrderStatusHistory::class)->orderBy('id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function governorate(): BelongsTo
    {
        return $this->belongsTo(Governorate::class);
    }

    public function coupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->latest('id');
    }

    public function isOnline(): bool
    {
        return in_array($this->payment_method, ['card', 'wallet'], true);
    }

    public function canBeCancelledByCustomer(): bool
    {
        return in_array($this->status, [OrderStatus::AWAITING_PAYMENT, OrderStatus::PENDING], true);
    }

    /** An unpaid online order the customer can still pay (retry after a failed card). */
    public function canPay(): bool
    {
        return $this->status === OrderStatus::AWAITING_PAYMENT && $this->isOnline()
            && $this->payment_status !== 'paid' && (! $this->payment_due_at || $this->payment_due_at->isFuture());
    }
}
