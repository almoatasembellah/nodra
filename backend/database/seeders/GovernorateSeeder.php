<?php

namespace Database\Seeders;

use App\Models\Governorate;
use Illuminate\Database\Seeder;

/**
 * Egypt's 27 governorates. The shipping fees are PLACEHOLDERS: set the real
 * prices from Admin → Shipping. Safe to re-run: existing rows are left alone.
 */
class GovernorateSeeder extends Seeder
{
    public function run(): void
    {
        $rows = [
            // [ar, en, fee, days min, days max]
            ['القاهرة', 'Cairo', 60, 1, 3],
            ['الجيزة', 'Giza', 60, 1, 3],
            ['الإسكندرية', 'Alexandria', 70, 2, 3],
            ['القليوبية', 'Qalyubia', 70, 2, 3],
            ['الشرقية', 'Sharqia', 75, 2, 4],
            ['الدقهلية', 'Dakahlia', 75, 2, 4],
            ['الغربية', 'Gharbia', 75, 2, 4],
            ['المنوفية', 'Monufia', 75, 2, 4],
            ['البحيرة', 'Beheira', 75, 2, 4],
            ['كفر الشيخ', 'Kafr El Sheikh', 75, 2, 4],
            ['دمياط', 'Damietta', 80, 2, 4],
            ['بورسعيد', 'Port Said', 80, 2, 4],
            ['الإسماعيلية', 'Ismailia', 80, 2, 4],
            ['السويس', 'Suez', 80, 2, 4],
            ['الفيوم', 'Faiyum', 85, 3, 5],
            ['بني سويف', 'Beni Suef', 85, 3, 5],
            ['المنيا', 'Minya', 90, 3, 5],
            ['أسيوط', 'Asyut', 95, 3, 6],
            ['سوهاج', 'Sohag', 95, 3, 6],
            ['قنا', 'Qena', 100, 4, 6],
            ['الأقصر', 'Luxor', 100, 4, 6],
            ['أسوان', 'Aswan', 110, 4, 7],
            ['البحر الأحمر', 'Red Sea', 120, 4, 7],
            ['الوادي الجديد', 'New Valley', 130, 5, 8],
            ['مطروح', 'Matrouh', 120, 4, 7],
            ['شمال سيناء', 'North Sinai', 130, 5, 8],
            ['جنوب سيناء', 'South Sinai', 130, 4, 7],
        ];

        foreach ($rows as $i => [$ar, $en, $fee, $min, $max]) {
            Governorate::firstOrCreate(['name_en' => $en], [
                'name_ar' => $ar,
                'shipping_fee' => $fee,
                'delivery_days_min' => $min,
                'delivery_days_max' => $max,
                'sort_order' => $i + 1,
                'is_active' => true,
            ]);
        }
    }
}
