<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->nullable()->unique();
            $table->string('access_token', 64);                // lets a guest open her own order page
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('customer_name', 120);
            $table->string('phone', 20)->index();
            $table->string('alt_phone', 20)->nullable();
            $table->string('email', 190)->nullable();
            $table->foreignId('governorate_id')->nullable()->constrained()->nullOnDelete();
            $table->string('governorate_name', 60);            // snapshot
            $table->string('city', 120);
            $table->string('address', 500);
            $table->string('notes', 500)->nullable();          // from the customer
            $table->string('admin_note', 2000)->nullable();    // internal
            $table->decimal('subtotal', 10, 2);
            $table->decimal('discount', 10, 2)->default(0);
            $table->decimal('shipping_fee', 10, 2)->default(0);
            $table->decimal('total', 10, 2);
            $table->foreignId('coupon_id')->nullable()->constrained()->nullOnDelete();
            $table->string('coupon_code', 40)->nullable();     // snapshot
            $table->string('payment_method', 16)->default('cod');
            $table->string('payment_status', 16)->default('pending'); // pending | paid | refunded
            $table->string('status', 16)->default('pending');
            $table->string('locale', 5)->default('ar');
            $table->string('ip', 45)->nullable();
            $table->timestamp('placed_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'placed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
