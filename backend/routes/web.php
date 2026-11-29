<?php

use App\Http\Controllers\PaymentController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::get('/robots.txt', [SpaController::class, 'robots']);

// Paymob sends the shopper's browser back here after paying
Route::get('/payments/paymob/return', [PaymentController::class, 'return'])->name('payments.return');

// Local test gateway (stands in for Paymob). Never registered on a real server.
if (config('services.paymob.driver') === 'fake' && app()->environment(['local', 'testing'])) {
    Route::get('/payments/fake', [PaymentController::class, 'fakePage'])->middleware('signed')->name('payments.fake');
    Route::post('/payments/fake/complete', [PaymentController::class, 'fakeComplete'])->name('payments.fake.complete');
}
Route::get('/sitemap.xml', [SpaController::class, 'sitemap']);

// Everything else (except /api, /sanctum, /up and real files) is the React app
Route::get('/{any?}', SpaController::class)
    ->where('any', '^(?!api/|sanctum/|up$|spa/|storage/|uploads/|payments/).*$')
    ->name('spa');
