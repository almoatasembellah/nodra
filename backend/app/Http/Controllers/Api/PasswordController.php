<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class PasswordController extends Controller
{
    /** Always the same answer, whether the email exists or not (no account fishing). */
    public function forgot(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $user = User::where('email', Str::lower($data['email']))->where('is_active', true)->first();
        if ($user) {
            // Sent after the response: the reply is just as fast whether the account exists or not
            // (a slow reply would reveal it). The email goes out in HER language.
            $email = $user->email;
            $locale = $user->locale ?: app()->getLocale();
            \Illuminate\Support\defer(function () use ($email, $locale) {
                $prev = app()->getLocale();
                app()->setLocale($locale);
                try {
                    Password::broker()->sendResetLink(['email' => $email]);
                } finally {
                    app()->setLocale($prev);
                }
            });
        }

        return response()->json(['message' => __('messages.reset_link_sent')]);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', PasswordRule::defaults()],
        ]);

        $status = Password::broker()->reset(
            ['email' => Str::lower($data['email']), 'token' => $data['token'], 'password' => $data['password'], 'password_confirmation' => $request->input('password_confirmation')],
            function (User $user, string $password) {
                $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
                // sign out everywhere else
                DB::table('sessions')->where('user_id', $user->id)->delete();
                $user->tokens()->delete();
                event(new PasswordReset($user));
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __('messages.reset_link_invalid')]);
        }

        return response()->json(['message' => __('messages.password_changed')]);
    }
}
