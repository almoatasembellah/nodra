<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per payment attempt (a customer can retry after a failed card).
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 20);                       // paymob | fake (local only)
            $table->string('method', 16);                         // card | wallet
            $table->string('reference', 64)->unique();            // our special_reference sent to Paymob
            $table->string('intention_id', 100)->nullable();      // Paymob intention id
            $table->string('provider_order_id', 64)->nullable()->index();
            $table->string('transaction_id', 64)->nullable()->unique();
            $table->unsignedBigInteger('amount_cents');
            $table->string('currency', 3)->default('EGP');
            $table->string('status', 16)->default('initiated');   // initiated | paid | failed
            $table->string('failure_reason', 255)->nullable();
            $table->string('card_brand', 40)->nullable();
            $table->string('card_last4', 8)->nullable();
            $table->json('payload')->nullable();                  // last callback, for support
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
