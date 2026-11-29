<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('slug', 180)->unique();
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->decimal('price', 10, 2);                  // EGP
            $table->decimal('compare_at_price', 10, 2)->nullable(); // old price (shown struck through)
            $table->string('status', 12)->default('draft');   // draft | active | archived
            $table->boolean('is_featured')->default(false);
            $table->boolean('is_limited')->default(false);    // "قطعة نادرة" badge
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'category_id']);
            $table->index(['status', 'is_featured']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
