<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The Arabic store name is نُدرة (it was written نودرا). Rename it in the content
 * the admin can edit: pages and settings (home layout, store info).
 */
return new class extends Migration
{
    private array $columns = [
        'pages' => ['title_ar', 'body_ar'],
        'settings' => ['value'],
    ];

    public function up(): void
    {
        $this->swap('نودرا', 'نُدرة');
    }

    public function down(): void
    {
        $this->swap('نُدرة', 'نودرا');
    }

    private function swap(string $from, string $to): void
    {
        foreach ($this->columns as $table => $cols) {
            foreach ($cols as $col) {
                DB::table($table)->where($col, 'like', '%'.$from.'%')
                    ->update([$col => DB::raw('REPLACE('.$col.', '.DB::getPdo()->quote($from).', '.DB::getPdo()->quote($to).')')]);
            }
        }
        Cache::flush();
    }
};
