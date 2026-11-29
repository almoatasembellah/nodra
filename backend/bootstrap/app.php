<?php

use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\SetLocale;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Exceptions\UnauthorizedException;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Sanctum SPA cookie auth for requests coming from the React app
        $middleware->statefulApi();
        $middleware->api(prepend: [SetLocale::class]);
        $middleware->alias([
            'active' => EnsureUserIsActive::class,
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Every API error = { message (in the user's language), code (short, for support) }
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());

        $json = fn (string $key, string $code, int $status) => response()->json([
            'message' => __("messages.$key"),
            'code' => $code,
        ], $status);

        $exceptions->render(function (ValidationException $e, Request $r) {
            if (! $r->is('api/*')) {
                return null;
            }

            return response()->json([
                'message' => __('messages.validation_failed'),
                'code' => 'VALIDATION',
                'errors' => $e->errors(),
            ], $e->status);
        });
        $exceptions->render(fn (AuthenticationException $e, Request $r) => $r->is('api/*') ? $json('unauthenticated', 'UNAUTHENTICATED', 401) : null);
        $exceptions->render(fn (UnauthorizedException $e, Request $r) => $r->is('api/*') ? $json('forbidden', 'FORBIDDEN', 403) : null);
        $exceptions->render(fn (AuthorizationException $e, Request $r) => $r->is('api/*') ? $json('forbidden', 'FORBIDDEN', 403) : null);
        $exceptions->render(fn (AccessDeniedHttpException $e, Request $r) => $r->is('api/*') ? $json('forbidden', 'FORBIDDEN', 403) : null);
        $exceptions->render(fn (ModelNotFoundException $e, Request $r) => $r->is('api/*') ? $json('not_found', 'NOT_FOUND', 404) : null);
        $exceptions->render(fn (NotFoundHttpException $e, Request $r) => $r->is('api/*') ? $json('not_found', 'NOT_FOUND', 404) : null);
        $exceptions->render(fn (ThrottleRequestsException $e, Request $r) => $r->is('api/*') ? $json('too_many', 'TOO_MANY', 429) : null);
        $exceptions->render(fn (TokenMismatchException $e, Request $r) => $r->is('api/*') ? $json('session_expired', 'CSRF', 419) : null);
        $exceptions->render(function (HttpExceptionInterface $e, Request $r) use ($json) {
            if (! $r->is('api/*') || $e->getStatusCode() !== 419) {
                return null;
            }

            return $json('session_expired', 'CSRF', 419);
        });
    })->create();

// Shared hosting (Hostinger): the web folder is not "public" inside the app. public/index.php records
// where it is, so artisan, cron and cached config all use the same folder for uploads.
if (is_file($marker = $app->storagePath('app/.public_path')) && is_dir($web = trim((string) file_get_contents($marker)))) {
    $app->usePublicPath($web);
}

return $app;
