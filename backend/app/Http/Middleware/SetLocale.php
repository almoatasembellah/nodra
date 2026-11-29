<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Picks ar/en from the X-Locale header (sent by the SPA), then Accept-Language. */
class SetLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        $supported = config('nodra.locales');
        $locale = $request->header('X-Locale');

        if (! in_array($locale, $supported, true)) {
            $locale = $request->getPreferredLanguage($supported) ?? config('app.locale');
        }

        app()->setLocale($locale);

        $response = $next($request);
        $response->headers->set('Content-Language', $locale);

        return $response;
    }
}
