<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Services\Notifier;
use App\Services\PaymentService;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Store settings editable from the admin (notification emails, contact numbers, payment switches). */
class SettingsController extends Controller
{
    public function __construct(private PaymentService $payments) {}

    public function show(): JsonResponse
    {
        $gw = $this->payments->gateway();

        return response()->json(['data' => [
            'notify_emails' => (string) Setting::get('notify_emails', ''),
            'contact_phone' => (string) Setting::get('contact_phone', ''),
            'contact_whatsapp' => (string) Setting::get('contact_whatsapp', ''),
            'cod_enabled' => Setting::get('cod_enabled', '1') !== '0',
            'online_enabled' => Setting::get('online_enabled', '1') !== '0',
            // read-only: what the server's .env allows
            'gateway' => [
                'driver' => $gw->name(),
                'card_ready' => $gw->supports('card'),
                'wallet_ready' => $gw->supports('wallet'),
                'webhook_url' => rtrim(config('app.url'), '/').'/api/v1/payments/paymob/webhook',
                'return_url' => rtrim(config('app.url'), '/').'/payments/paymob/return',
            ],
            'mail' => [
                'mailer' => config('mail.default'),
                'from' => config('mail.from.address'),
                'team_recipients' => Notifier::teamEmails(),
            ],
        ]]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'notify_emails' => ['nullable', 'string', 'max:500'],
            'contact_phone' => ['nullable', 'string', 'max:30'],
            'contact_whatsapp' => ['nullable', 'string', 'max:30'],
            'cod_enabled' => ['required', 'boolean'],
            'online_enabled' => ['required', 'boolean'],
        ]);

        $emails = collect(preg_split('/[\s,;]+/', (string) ($data['notify_emails'] ?? '')))->filter();
        $bad = $emails->reject(fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL));
        if ($bad->isNotEmpty()) {
            return response()->json(['message' => __('messages.validation_failed'), 'code' => 'VALIDATION',
                'errors' => ['notify_emails' => [__('messages.bad_emails', ['emails' => $bad->implode(', ')])]]], 422);
        }
        if (! $data['cod_enabled'] && ! $data['online_enabled']) {
            return response()->json(['message' => __('messages.validation_failed'), 'code' => 'VALIDATION',
                'errors' => ['cod_enabled' => [__('messages.need_one_payment')]]], 422);
        }
        foreach (['contact_phone', 'contact_whatsapp'] as $k) {
            if (! empty($data[$k]) && ! preg_match(config('nodra.phone_regex'), Phone::normalize($data[$k]))) {
                return response()->json(['message' => __('messages.validation_failed'), 'code' => 'VALIDATION',
                    'errors' => [$k => [__('validation.custom.phone.regex')]]], 422);
            }
        }

        Setting::put('notify_emails', $emails->unique()->implode(', '));
        Setting::put('contact_phone', ! empty($data['contact_phone']) ? Phone::normalize($data['contact_phone']) : '');
        Setting::put('contact_whatsapp', ! empty($data['contact_whatsapp']) ? Phone::normalize($data['contact_whatsapp']) : '');
        Setting::put('cod_enabled', $data['cod_enabled'] ? '1' : '0');
        Setting::put('online_enabled', $data['online_enabled'] ? '1' : '0');

        return $this->show();
    }
}
