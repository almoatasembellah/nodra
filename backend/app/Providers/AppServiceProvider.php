<?php

namespace App\Providers;

use App\Models\User;
use App\Support\Permissions;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // The Super admin passes every permission check (including ones added later).
        Gate::before(fn (User $user) => $user->isSuperAdmin() ? true : null);

        Password::defaults(fn () => Password::min(8)->letters()->numbers());

        \Illuminate\Auth\Notifications\ResetPassword::createUrlUsing(fn ($user, string $token) => rtrim(config('nodra.frontend_url'), '/')
            .'/reset-password?token='.$token.'&email='.urlencode($user->email));
        \Illuminate\Auth\Notifications\ResetPassword::toMailUsing(fn ($user, string $token) => (new \Illuminate\Notifications\Messages\MailMessage)
            ->subject(__('mail.reset_subject'))
            ->greeting(__('mail.reset_greeting', ['name' => $user->name]))
            ->line(__('mail.reset_line'))
            ->action(__('mail.reset_action'), rtrim(config('nodra.frontend_url'), '/').'/reset-password?token='.$token.'&email='.urlencode($user->email))
            ->line(__('mail.reset_expire', ['count' => config('auth.passwords.users.expire')]))
            ->line(__('mail.reset_ignore'))
            ->salutation(__('mail.reset_salutation')));

        $this->rateLimits();
    }

    /**
     * Named limiters keyed by what they protect, not one shared per-IP bucket
     * (many shoppers can share one IP behind a mobile carrier / office NAT).
     */
    private function rateLimits(): void
    {
        // Non-SPA requests (curl, webhooks) have no session: fall back to the IP
        RateLimiter::for('api', fn (Request $r) => Limit::perMinute(120)->by(
            $r->user()?->id ?: ($r->hasSession() ? 'sess:'.$r->session()->getId() : 'ip:'.$r->ip())
        ));

        RateLimiter::for('login', fn (Request $r) => [
            Limit::perMinute(5)->by('login:'.Str::lower((string) $r->input('email')).'|'.$r->ip()),
            Limit::perMinute(30)->by('login-ip:'.$r->ip()),
        ]);

        RateLimiter::for('register', fn (Request $r) => Limit::perMinute(10)->by('register:'.$r->ip()));

        // Bag preview fires on every change: generous, per session/IP
        RateLimiter::for('quote', fn (Request $r) => Limit::perMinute(90)->by('quote:'.($r->hasSession() ? $r->session()->getId() : $r->ip())));
        // Placing orders: per phone number and per IP (shared office/carrier IPs still get 20/min)
        RateLimiter::for('checkout', fn (Request $r) => [
            Limit::perMinute(5)->by('co-phone:'.preg_replace('/\D/', '', (string) $r->input('phone'))),
            Limit::perMinute(20)->by('co-ip:'.$r->ip()),
        ]);

        RateLimiter::for('password', fn (Request $r) => [
            Limit::perMinute(5)->by('pw:'.Str::lower((string) $r->input('email'))),
            Limit::perMinute(10)->by('pw-ip:'.$r->ip()),
        ]);
        RateLimiter::for('reviews', fn (Request $r) => Limit::perMinute(5)->by('rev:'.($r->user()?->id ?: $r->ip())));
        RateLimiter::for('webhook', fn (Request $r) => Limit::perMinute(120)->by('hook:'.$r->ip()));

        RateLimiter::for('client-log', fn (Request $r) => Limit::perMinute(20)->by('clog:'.$r->ip()));
    }
}
