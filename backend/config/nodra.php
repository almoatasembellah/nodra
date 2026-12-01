<?php

return [
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),

    'super_admin' => [
        'name' => env('SUPER_ADMIN_NAME', 'Al-Mutasim Bellah'),
        'email' => env('SUPER_ADMIN_EMAIL'),
        'password' => env('SUPER_ADMIN_PASSWORD'),
    ],

    'locales' => ['ar', 'en'],

    // fallback for the "new order" alert when Admin → Settings has no emails
    'notify_emails' => env('STORE_NOTIFY_EMAILS'),

    // "باقي X قطع" shows when a product's total stock is at or below this
    'low_stock_threshold' => (int) env('LOW_STOCK_THRESHOLD', 5),

    // Egyptian mobile: 010 / 011 / 012 / 015 + 8 digits
    'phone_regex' => '/^01[0125][0-9]{8}$/',

    // Default SEO meta injected into the SPA shell (overridden per page later from the admin)
    'seo' => [
        'ar' => [
            'title' => 'نُدرة | أزياء حريمي',
            'description' => 'نُدرة — قطع أزياء حريمي مختارة بعناية، بتوصيل لكل محافظات مصر والدفع عند الاستلام.',
        ],
        'en' => [
            'title' => 'Nodra | Womenswear',
            'description' => 'Nodra — carefully chosen womenswear pieces, delivered across Egypt with cash on delivery.',
        ],
    ],
];
