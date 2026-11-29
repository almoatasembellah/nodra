<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Test payment (local only)</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: start center; background: #1d2a3a; font-family: Tahoma, 'Segoe UI', Arial, sans-serif; color: #1d2a3a; padding: 24px 16px; box-sizing: border-box; }
  .card { width: min(100%, 440px); background: #fff; padding: 28px; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
  .tag { display: inline-block; background: #ffcf33; color: #000; font-weight: bold; font-size: 13px; padding: 4px 10px; margin-bottom: 14px; }
  h1 { font-size: 22px; margin: 0 0 6px; }
  p { color: #556; line-height: 1.6; margin: 0 0 6px; }
  .amount { font-size: 30px; font-weight: bold; margin: 18px 0; direction: ltr; text-align: right; }
  button { width: 100%; min-height: 52px; font-size: 17px; font-weight: bold; border: 0; cursor: pointer; margin-top: 10px; }
  .pay { background: #1f8a4c; color: #fff; }
  .decline { background: #fff; color: #b3261e; border: 2px solid #b3261e; }
</style>
</head>
<body>
<main class="card">
  <span class="tag">LOCAL TEST — مش دفع حقيقي</span>
  <h1>صفحة دفع تجريبية</h1>
  <p>الصفحة دي بتشتغل على جهازك بس، مكان Paymob، عشان نجرّب الطلب بالكامل. على السيرفر الحقيقي العميلة هتروح لصفحة Paymob.</p>
  <p>الطلب: <b dir="ltr">{{ $payment->order->number }}</b> — الطريقة: {{ $payment->method === 'wallet' ? 'محفظة' : 'كارت' }}</p>
  <div class="amount">EGP {{ number_format($payment->amount_cents / 100, 2) }}</div>
  <form method="post" action="{{ route('payments.fake.complete') }}">
    @csrf
    <input type="hidden" name="reference" value="{{ $payment->reference }}">
    <button class="pay" name="outcome" value="pay">ادفع (نجاح)</button>
    <button class="decline" name="outcome" value="decline">ارفض الكارت (فشل)</button>
  </form>
</main>
</body>
</html>
