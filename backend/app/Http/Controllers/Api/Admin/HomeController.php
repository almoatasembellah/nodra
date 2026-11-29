<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Support\HomeLayout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Home page builder: order, on/off and texts/images of each section. */
class HomeController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->present(HomeLayout::get())]);
    }

    public function update(Request $request): JsonResponse
    {
        $request->validate(['sections' => ['required', 'array'], 'sections.*.type' => ['required', 'string']]);
        // validate() would return only the "type" keys; HomeLayout::clean() whitelists every field itself
        $clean = HomeLayout::clean((array) $request->input('sections'));
        Setting::put(HomeLayout::KEY, json_encode($clean, JSON_UNESCAPED_UNICODE));

        return response()->json(['data' => $this->present($clean)]);
    }

    public function reset(): JsonResponse
    {
        Setting::put(HomeLayout::KEY, null);

        return $this->show();
    }

    private function present(array $sections): array
    {
        return array_map(fn ($s) => array_key_exists('image', $s) ? $s + ['image_url' => HomeLayout::imageUrl($s['image'])] : $s, $sections);
    }
}
