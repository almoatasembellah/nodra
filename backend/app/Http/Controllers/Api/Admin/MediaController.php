<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Image upload for content (hero, banner, category images). Resized in the browser first. */
class MediaController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $request->validate(['image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:6144']]);
        $file = $request->file('image');
        $size = @getimagesize($file->getRealPath()) ?: [null, null];
        $ext = strtolower($file->guessExtension() ?: 'jpg');
        $path = $file->storeAs('content', Str::uuid().'.'.$ext, 'uploads');

        return response()->json(['data' => [
            'path' => $path, 'url' => '/uploads/'.$path, 'width' => $size[0], 'height' => $size[1],
        ]], 201);
    }
}
