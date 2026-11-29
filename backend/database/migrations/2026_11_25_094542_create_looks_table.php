<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('looks', function (Blueprint $table) {
            $table->id();
            $table->string('name_ar', 120);
            $table->string('name_en', 120);
            $table->string('description_ar', 300)->nullable();
            $table->string('description_en', 300)->nullable();
            $table->string('image_path')->nullable();               // full-body cut-out (transparent PNG/WebP)
            $table->unsignedTinyInteger('bundle_discount')->default(0); // % off when the whole look is in the bag
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('looks');
    }
};
