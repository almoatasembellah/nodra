<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = [
        'order_id', 'provider', 'method', 'reference', 'intention_id', 'provider_order_id', 'transaction_id',
        'amount_cents', 'currency', 'status', 'failure_reason', 'card_brand', 'card_last4', 'payload', 'paid_at',
    ];

    protected function casts(): array
    {
        return ['amount_cents' => 'integer', 'payload' => 'array', 'paid_at' => 'datetime'];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
