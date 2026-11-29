<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('governorates', function (Blueprint $table) {
            $table->id();
            $table->string('name_ar', 60);
            $table->string('name_en', 60)->unique();
            $table->decimal('shipping_fee', 10, 2)->default(0);
            $table->unsignedTinyInteger('delivery_days_min')->default(2);
            $table->unsignedTinyInteger('delivery_days_max')->default(4);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('governorates');
    }
};
