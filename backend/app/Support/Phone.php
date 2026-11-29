<?php

namespace App\Support;

final class Phone
{
    /**
     * Normalise an Egyptian mobile typed any way: Arabic-Indic digits (٠١٠…),
     * spaces/dashes, +20 / 0020 / 20 prefix → "01012345678".
     */
    public static function normalize(?string $raw): string
    {
        $s = strtr((string) $raw, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']);
        $s = preg_replace('/\D+/', '', $s) ?? '';
        if (str_starts_with($s, '0020')) {
            $s = substr($s, 4);
        } elseif (str_starts_with($s, '20') && strlen($s) === 12) {
            $s = substr($s, 2);
        }
        if (strlen($s) === 10 && str_starts_with($s, '1')) {
            $s = '0'.$s;
        }

        return $s;
    }
}
