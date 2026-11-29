@php
    $ar = app()->getLocale() !== 'en';
    $dir = $ar ? 'rtl' : 'ltr';
    $align = $ar ? 'right' : 'left';
    $alignEnd = $ar ? 'left' : 'right';
    $money = fn ($v) => $ar ? number_format((float) $v).' ج.م' : 'EGP '.number_format((float) $v);
    $forTeam = $forTeam ?? false;
    $base = rtrim(config('app.url'), '/');
@endphp
<!doctype html>
<html lang="{{ $ar ? 'ar' : 'en' }}" dir="{{ $dir }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{{ $heading }}</title>
</head>
<body style="margin:0;padding:0;background:#F4EEE6;color:#2B211C;font-family:Tahoma,'Segoe UI',Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4EEE6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FBF8F3;border:1px solid #e3d9cc;" dir="{{ $dir }}">
    <tr><td style="background:#2B211C;padding:22px 28px;text-align:center;">
        <span style="font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:8px;color:#F4EEE6;">NODRA</span>
    </td></tr>
    <tr><td style="padding:28px 28px 8px;text-align:{{ $align }};">
        <h1 style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#2B211C;">{{ $heading }}</h1>
        <p style="margin:0 0 6px;font-size:16px;line-height:1.7;color:#5A4A40;">{{ $intro }}</p>
        <p style="margin:12px 0 0;font-size:15px;color:#5A4A40;">{{ __('mail.order_number') }}: <b style="color:#2B211C;direction:ltr;unicode-bidi:embed;">{{ $order->number }}</b></p>
    </td></tr>

    <tr><td style="padding:16px 28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e3d9cc;">
            @foreach ($order->items as $item)
                <tr>
                    <td width="64" style="padding:12px 0;vertical-align:top;">
                        @if ($item->image)
                            <img src="{{ $base.$item->image }}" width="56" height="72" alt="" style="display:block;width:56px;height:72px;object-fit:cover;background:#EAE1D5;border:0;">
                        @endif
                    </td>
                    <td style="padding:12px 10px;vertical-align:top;text-align:{{ $align }};font-size:15px;">
                        <b>{{ $ar ? $item->name_ar : ($item->name_en ?: $item->name_ar) }}</b><br>
                        <span style="color:#5A4A40;font-size:14px;">{{ collect([$ar ? $item->color_ar : ($item->color_en ?: $item->color_ar), $item->size])->filter()->implode(' · ') }} — {{ $item->quantity }} × {{ $money($item->unit_price) }}</span>
                        @if ($forTeam && $item->sku)<br><span style="color:#5A4A40;font-size:12px;">SKU: {{ $item->sku }}</span>@endif
                    </td>
                    <td style="padding:12px 0;vertical-align:top;text-align:{{ $alignEnd }};font-size:15px;white-space:nowrap;"><b>{{ $money($item->line_total) }}</b></td>
                </tr>
            @endforeach
        </table>
    </td></tr>

    <tr><td style="padding:0 28px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e3d9cc;font-size:15px;">
            <tr><td style="padding:8px 0;color:#5A4A40;text-align:{{ $align }};">{{ __('mail.subtotal') }}</td><td style="padding:8px 0;text-align:{{ $alignEnd }};">{{ $money($order->subtotal) }}</td></tr>
            @if ((float) $order->discount > 0)
                <tr><td style="padding:4px 0;color:#56644A;text-align:{{ $align }};">{{ __('mail.discount') }} ({{ $order->coupon_code }})</td><td style="padding:4px 0;color:#56644A;text-align:{{ $alignEnd }};">− {{ $money($order->discount) }}</td></tr>
            @endif
            @if ((float) $order->bundle_discount > 0)
                <tr><td style="padding:4px 0;color:#56644A;text-align:{{ $align }};">{{ __('mail.bundle') }}</td><td style="padding:4px 0;color:#56644A;text-align:{{ $alignEnd }};">− {{ $money($order->bundle_discount) }}</td></tr>
            @endif
            <tr><td style="padding:4px 0;color:#5A4A40;text-align:{{ $align }};">{{ __('mail.shipping') }}</td><td style="padding:4px 0;text-align:{{ $alignEnd }};">{{ (float) $order->shipping_fee > 0 ? $money($order->shipping_fee) : __('mail.free') }}</td></tr>
            <tr><td style="padding:10px 0;border-top:1px solid #e3d9cc;font-size:17px;text-align:{{ $align }};"><b>{{ __('mail.total') }}</b></td><td style="padding:10px 0;border-top:1px solid #e3d9cc;font-size:17px;text-align:{{ $alignEnd }};"><b>{{ $money($order->total) }}</b></td></tr>
            <tr><td colspan="2" style="padding:2px 0 0;color:#5A4A40;font-size:14px;text-align:{{ $align }};">{{ __('mail.payment') }}: {{ __('mail.pay_'.$order->payment_method) }}{{ $order->payment_status === 'paid' ? ' — '.__('mail.paid') : '' }}</td></tr>
        </table>
    </td></tr>

    <tr><td style="padding:0 28px 20px;text-align:{{ $align }};font-size:15px;line-height:1.7;">
        <div style="background:#F4EEE6;padding:14px 16px;">
            <b>{{ __('mail.delivery_to') }}</b><br>
            {{ $order->customer_name }} — <span style="direction:ltr;unicode-bidi:embed;">{{ $order->phone }}</span><br>
            {{ $order->governorate_name }} — {{ $order->city }}<br>
            {{ $order->address }}
            @if ($order->notes)<br><span style="color:#5A4A40;">{{ __('mail.notes') }}: {{ $order->notes }}</span>@endif
        </div>
    </td></tr>

    <tr><td align="center" style="padding:4px 28px 30px;">
        <a href="{{ $link }}" style="display:inline-block;background:#9A5039;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 32px;">{{ $linkLabel }}</a>
    </td></tr>

    <tr><td style="padding:18px 28px;border-top:1px solid #e3d9cc;text-align:center;color:#5A4A40;font-size:13px;line-height:1.6;">
        {{ __('mail.footer') }}
    </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
