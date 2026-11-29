<?php

use App\Http\Controllers\Api\AccountOrderController;
use App\Http\Controllers\Api\Admin\CategoryController;
use App\Http\Controllers\Api\Admin\HomeController;
use App\Http\Controllers\Api\Admin\LookController as AdminLookController;
use App\Http\Controllers\Api\Admin\MediaController;
use App\Http\Controllers\Api\Admin\PageController;
use App\Http\Controllers\Api\Admin\ReviewController as AdminReviewController;
use App\Http\Controllers\Api\Admin\CouponController;
use App\Http\Controllers\Api\Admin\CustomerController;
use App\Http\Controllers\Api\Admin\OrderController;
use App\Http\Controllers\Api\Admin\SettingsController;
use App\Http\Controllers\Api\Admin\ShippingController;
use App\Http\Controllers\Api\Admin\StatsController;
use App\Http\Controllers\Api\Admin\OptionController;
use App\Http\Controllers\Api\Admin\ProductController;
use App\Http\Controllers\Api\Admin\ProductImageController;
use App\Http\Controllers\Api\Admin\RoleController;
use App\Http\Controllers\Api\Admin\StaffController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\ClientLogController;
use App\Http\Controllers\Api\ContentController;
use App\Http\Controllers\Api\LookController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\WishlistController;
use App\Http\Controllers\Api\PasswordController;
use App\Http\Controllers\PaymentController;
use Illuminate\Support\Facades\Route;

// Everything here is under /api/v1 (see bootstrap/app.php)

Route::middleware('throttle:api')->group(function () {
    Route::get('/health', fn () => ['ok' => true, 'locale' => app()->getLocale()])->name('health');

    Route::prefix('auth')->name('auth.')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register')->name('register');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login');

        Route::post('/forgot-password', [PasswordController::class, 'forgot'])->middleware('throttle:password')->name('forgot');
        Route::post('/reset-password', [PasswordController::class, 'reset'])->middleware('throttle:password')->name('reset');

        Route::middleware(['auth:sanctum', 'active'])->group(function () {
            Route::get('/me', [AuthController::class, 'me'])->name('me');
            Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
        });
    });

    // Public store catalog
    Route::prefix('catalog')->name('catalog.')->group(function () {
        Route::get('/categories', [CatalogController::class, 'categories'])->name('categories');
        Route::get('/featured', [CatalogController::class, 'featured'])->name('featured');
        Route::get('/products', [CatalogController::class, 'products'])->name('products');
        Route::get('/products/{slug}', [CatalogController::class, 'product'])->name('product');
        Route::get('/products/{slug}/reviews', [ReviewController::class, 'index'])->name('reviews');
        Route::post('/products/{slug}/reviews', [ReviewController::class, 'store'])->middleware(['auth:sanctum', 'active', 'throttle:reviews'])->name('reviews.store');
    });

    // Content: home page sections and CMS pages
    Route::get('/home', [ContentController::class, 'home'])->name('home');
    Route::get('/looks', [LookController::class, 'index'])->name('looks');
    Route::get('/pages/{slug}', [ContentController::class, 'page'])->name('pages.show');

    // Bag, checkout and the customer's order page
    Route::get('/governorates', [CheckoutController::class, 'governorates'])->name('governorates');
    Route::get('/checkout/config', [CheckoutController::class, 'config'])->name('checkout.config');
    Route::get('/store-info', [CheckoutController::class, 'storeInfo'])->name('store-info');
    Route::post('/orders/{number}/pay', [CheckoutController::class, 'pay'])->middleware('throttle:checkout')->name('orders.pay');
    Route::post('/cart/quote', [CheckoutController::class, 'quote'])->middleware('throttle:quote')->name('cart.quote');
    Route::post('/checkout', [CheckoutController::class, 'place'])->middleware('throttle:checkout')->name('checkout');
    Route::get('/orders/{number}', [CheckoutController::class, 'show'])->name('orders.show');
    Route::post('/orders/{number}/cancel', [CheckoutController::class, 'cancel'])->middleware('throttle:checkout')->name('orders.cancel');

    Route::middleware(['auth:sanctum', 'active'])->prefix('account')->name('account.')->group(function () {
        Route::get('/orders', [AccountOrderController::class, 'index'])->name('orders');
        Route::get('/last-address', [AccountOrderController::class, 'lastAddress'])->name('last-address');
        Route::get('/wishlist', [WishlistController::class, 'index'])->name('wishlist');
        Route::post('/wishlist/sync', [WishlistController::class, 'sync'])->name('wishlist.sync');
        Route::post('/wishlist/{product}', [WishlistController::class, 'add'])->name('wishlist.add');
        Route::delete('/wishlist/{product}', [WishlistController::class, 'remove'])->name('wishlist.remove');
    });

    // Paymob → server (no session, no CSRF; trusted only through the HMAC signature)
    Route::post('/payments/paymob/webhook', [PaymentController::class, 'webhook'])->middleware('throttle:webhook')->name('payments.webhook');

    // Browser errors from phones (they can't show us their console)
    Route::post('/client-log', ClientLogController::class)->middleware('throttle:client-log')->name('client-log');

    Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'permission:dashboard.view'])->group(function () {
        Route::middleware('permission:users.manage')->group(function () {
            Route::get('/permissions', [RoleController::class, 'permissions'])->name('permissions');
            Route::apiResource('roles', RoleController::class)->except('show');

            Route::get('/staff', [StaffController::class, 'index'])->name('staff.index');
            Route::post('/staff', [StaffController::class, 'store'])->name('staff.store');
            Route::patch('/staff/{user}', [StaffController::class, 'update'])->name('staff.update');
            Route::post('/staff/{user}/reset-password', [StaffController::class, 'resetPassword'])->name('staff.reset-password');
            Route::delete('/staff/{user}', [StaffController::class, 'destroy'])->name('staff.destroy');
        });

        Route::get('/stats', StatsController::class)->name('stats');

        // -- Orders, customers, shipping, coupons --
        Route::middleware('permission:orders.view|orders.manage')->group(function () {
            Route::get('/orders', [OrderController::class, 'index'])->name('orders.index');
            Route::get('/orders/{order}', [OrderController::class, 'show'])->name('orders.show');
        });
        Route::middleware('permission:orders.manage')->group(function () {
            Route::post('/orders/{order}/status', [OrderController::class, 'status'])->name('orders.status');
            Route::patch('/orders/{order}/note', [OrderController::class, 'note'])->name('orders.note');
            Route::post('/orders/{order}/refunded', [OrderController::class, 'refunded'])->name('orders.refunded');
        });
        Route::get('/customers', [CustomerController::class, 'index'])->middleware('permission:customers.view')->name('customers.index');
        Route::middleware('permission:shipping.manage')->group(function () {
            Route::get('/shipping', [ShippingController::class, 'index'])->name('shipping.index');
            Route::put('/shipping', [ShippingController::class, 'update'])->name('shipping.update');
        });
        Route::middleware('permission:reviews.manage')->group(function () {
            Route::get('/reviews', [AdminReviewController::class, 'index'])->name('reviews.index');
            Route::patch('/reviews/{review}', [AdminReviewController::class, 'update'])->name('reviews.update');
            Route::delete('/reviews/{review}', [AdminReviewController::class, 'destroy'])->name('reviews.destroy');
        });
        Route::middleware('permission:content.manage')->group(function () {
            Route::get('/pages', [PageController::class, 'index'])->name('pages.index');
            Route::post('/pages', [PageController::class, 'store'])->name('pages.store');
            Route::get('/pages/{page}', [PageController::class, 'show'])->name('pages.show');
            Route::put('/pages/{page}', [PageController::class, 'update'])->name('pages.update');
            Route::delete('/pages/{page}', [PageController::class, 'destroy'])->name('pages.destroy');
            Route::get('/home', [HomeController::class, 'show'])->name('home.show');
            Route::put('/home', [HomeController::class, 'update'])->name('home.update');
            Route::post('/home/reset', [HomeController::class, 'reset'])->name('home.reset');
        });
        // image upload for content or category pictures
        Route::post('/media', [MediaController::class, 'store'])->middleware('permission:content.manage|categories.manage|looks.manage')->name('media.store');
        Route::middleware('permission:looks.manage')->group(function () {
            Route::get('/looks', [AdminLookController::class, 'index'])->name('looks.index');
            Route::post('/looks', [AdminLookController::class, 'store'])->name('looks.store');
            Route::post('/looks/reorder', [AdminLookController::class, 'reorder'])->name('looks.reorder');
            Route::get('/looks/{look}', [AdminLookController::class, 'show'])->name('looks.show');
            Route::put('/looks/{look}', [AdminLookController::class, 'update'])->name('looks.update');
            Route::delete('/looks/{look}', [AdminLookController::class, 'destroy'])->name('looks.destroy');
        });
        // the Looks Builder searches products to add as pieces
        Route::get('/looks-products', [AdminLookController::class, 'products'])->middleware('permission:looks.manage')->name('looks.products');
        Route::middleware('permission:settings.manage')->group(function () {
            Route::get('/settings', [SettingsController::class, 'show'])->name('settings.show');
            Route::put('/settings', [SettingsController::class, 'update'])->name('settings.update');
        });
        Route::middleware('permission:coupons.manage')->group(function () {
            Route::get('/coupons', [CouponController::class, 'index'])->name('coupons.index');
            Route::post('/coupons', [CouponController::class, 'store'])->name('coupons.store');
            Route::put('/coupons/{coupon}', [CouponController::class, 'update'])->name('coupons.update');
            Route::delete('/coupons/{coupon}', [CouponController::class, 'destroy'])->name('coupons.destroy');
        });

        // -- Catalog --
        // Reading the lists is allowed to anyone who works with products or categories
        Route::middleware('permission:products.view|products.manage|categories.manage')->group(function () {
            Route::get('/categories', [CategoryController::class, 'index'])->name('categories.index');
            Route::get('/options', [OptionController::class, 'index'])->name('options.index');
        });
        Route::middleware('permission:categories.manage')->group(function () {
            Route::post('/categories', [CategoryController::class, 'store'])->name('categories.store');
            Route::post('/categories/reorder', [CategoryController::class, 'reorder'])->name('categories.reorder');
            Route::put('/categories/{category}', [CategoryController::class, 'update'])->name('categories.update');
            Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])->name('categories.destroy');
        });
        Route::middleware('permission:products.view|products.manage')->group(function () {
            Route::get('/products', [ProductController::class, 'index'])->name('products.index');
            Route::get('/products/{product}', [ProductController::class, 'show'])->name('products.show');
        });
        Route::middleware('permission:products.manage')->group(function () {
            Route::post('/products', [ProductController::class, 'store'])->name('products.store');
            Route::put('/products/{product}', [ProductController::class, 'update'])->name('products.update');
            Route::delete('/products/{product}', [ProductController::class, 'destroy'])->name('products.destroy');

            Route::post('/products/{product}/images', [ProductImageController::class, 'store'])->name('products.images.store');
            Route::post('/products/{product}/images/reorder', [ProductImageController::class, 'reorder'])->name('products.images.reorder');
            Route::patch('/products/{product}/images/{image}', [ProductImageController::class, 'update'])->name('products.images.update');
            Route::delete('/products/{product}/images/{image}', [ProductImageController::class, 'destroy'])->name('products.images.destroy');

            Route::post('/options/colors', [OptionController::class, 'storeColor'])->name('options.colors.store');
            Route::put('/options/colors/{color}', [OptionController::class, 'updateColor'])->name('options.colors.update');
            Route::delete('/options/colors/{color}', [OptionController::class, 'destroyColor'])->name('options.colors.destroy');
            Route::post('/options/sizes', [OptionController::class, 'storeSize'])->name('options.sizes.store');
            Route::put('/options/sizes/{size}', [OptionController::class, 'updateSize'])->name('options.sizes.update');
            Route::delete('/options/sizes/{size}', [OptionController::class, 'destroySize'])->name('options.sizes.destroy');
            Route::post('/options/reorder', [OptionController::class, 'reorder'])->name('options.reorder');
        });
    });
});
