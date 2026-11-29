<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 80);                         // shown publicly (first name)
            $table->unsignedTinyInteger('rating');               // 1–5
            $table->string('title', 120)->nullable();
            $table->text('body')->nullable();
            $table->string('status', 12)->default('pending');   // pending | approved | rejected
            $table->boolean('verified_purchase')->default(false);
            $table->timestamps();
            $table->unique(['product_id', 'user_id']);           // one review per customer per product
            $table->index(['product_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reviews');
    }
};
