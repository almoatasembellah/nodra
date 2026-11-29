<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

class ClientLogController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'stack' => ['nullable', 'string', 'max:8000'],
            'url' => ['nullable', 'string', 'max:500'],
        ]);

        Log::channel('client')->warning($data['message'], [
            'stack' => $data['stack'] ?? null,
            'url' => $data['url'] ?? null,
            'user_id' => $request->user()?->id,
            'ua' => substr((string) $request->userAgent(), 0, 300),
            'ip' => $request->ip(),
        ]);

        return response()->noContent();
    }
}
