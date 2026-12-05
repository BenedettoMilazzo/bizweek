<?php

use App\Http\Controllers\Api\V1\Auth\AccountController;
use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\Business\BusinessAreaController as BA;
use App\Http\Controllers\Api\V1\Business\BusinessesController;
use App\Http\Controllers\Api\V1\Business\EngagementController as EN;
use App\Http\Controllers\Api\V1\Customer\CustomerAreaController as CA;
use App\Http\Controllers\Api\V1\Public\DirectoryController as Dir;
use App\Http\Controllers\Api\V1\Public\NewsletterController;
use Illuminate\Support\Facades\Route;

/*
| API v1 - documentazione completa in docs/openapi.yaml (servita anche su /api/v1/openapi.yaml).
*/
Route::prefix('v1')->group(function () {
    Route::get('health', function (\App\Services\Seo\HealthService $h) {
        $r = $h->check();
        return \App\Support\ApiResponse::ok($r, $r['status'] === 'ok' ? 200 : 503);
    });
    Route::get('public/sitemap.xml', fn (\App\Services\Seo\SitemapService $s) => ! app(\App\Services\Settings\SettingsService::class)->bool('seo.sitemap_enabled') ? \App\Support\ApiResponse::error('NOT_FOUND', 'Sitemap disattivata', 404) : response($s->xml(), 200, ['Content-Type' => 'application/xml; charset=utf-8', 'Cache-Control' => 'public, max-age=3600']));
    Route::get('public/robots.txt', fn (\App\Services\Seo\SitemapService $s) => response($s->robots(), 200, ['Content-Type' => 'text/plain; charset=utf-8']));
    Route::get('openapi.yaml', fn () => response()->file(is_file(base_path('docs/openapi.yaml')) ? base_path('docs/openapi.yaml') : base_path('../docs/openapi.yaml'), ['Content-Type' => 'application/yaml']));

    // ---------- autenticazione ----------
    Route::prefix('auth')->group(function () {
        Route::middleware('throttle:auth')->group(function () {
            Route::post('register', [AuthController::class, 'register'])->middleware('recaptcha:register');
            Route::post('login', [AuthController::class, 'login'])->middleware('recaptcha:login');
            Route::post('two-factor', [AuthController::class, 'twoFactor']);
            Route::post('forgot-password', [AuthController::class, 'forgot'])->middleware('recaptcha:forgot');
            Route::post('reset-password', [AuthController::class, 'reset']);
        });
        Route::get('email/verify/{id}/{hash}', [AuthController::class, 'verify'])->name('verification.verify');
        Route::middleware('auth:sanctum')->group(function () {
            Route::post('logout', [AuthController::class, 'logout']);
            Route::get('me', [AuthController::class, 'me']);
            Route::post('email/verification-notification', [AuthController::class, 'resendVerification'])->middleware('throttle:6,1');
            Route::get('sessions', [AuthController::class, 'sessions']);
            Route::delete('sessions/{sessionId}', [AuthController::class, 'destroySession']);
        });
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('account', [AccountController::class, 'show']);
        Route::put('account', [AccountController::class, 'update']);
        Route::delete('account', [AccountController::class, 'destroy']);
        Route::put('account/password', [AccountController::class, 'password']);
        Route::get('account/two-factor', [AccountController::class, 'twoFactorStatus']);
        Route::post('account/two-factor/setup', [AccountController::class, 'twoFactorSetup']);
        Route::post('account/two-factor/confirm', [AccountController::class, 'twoFactorConfirm']);
        Route::delete('account/two-factor', [AccountController::class, 'twoFactorDisable']);
        Route::get('notifications', [AccountController::class, 'notifications']);
        Route::post('notifications/read-all', [AccountController::class, 'readAllNotifications']);
        Route::post('notifications/{notificationId}/read', [AccountController::class, 'readNotification']);
    });

    // ---------- portale pubblico ----------
    Route::prefix('public')->middleware('throttle:public')->group(function () {
        Route::get('settings', fn (\App\Services\Settings\SettingsService $s) => \App\Support\ApiResponse::ok($s->publicSettings()));
        Route::get('home', [Dir::class, 'home']);
        Route::get('categories', [Dir::class, 'categories']);
        Route::get('categories/{slug}', [Dir::class, 'category']);
        Route::get('search', [Dir::class, 'search']);
        Route::get('search/suggest', [Dir::class, 'suggest']);
        Route::get('businesses/{slug}', [Dir::class, 'business']);
        Route::get('businesses/{slug}/reviews', [Dir::class, 'businessReviews']);
        Route::post('businesses/{slug}/reviews', [Dir::class, 'submitReview'])->middleware(['auth:sanctum', 'throttle:5,60', 'recaptcha:review']);
        Route::post('businesses/{slug}/events', [Dir::class, 'event'])->middleware('throttle:120,1');
        Route::post('businesses/{slug}/messages', [Dir::class, 'submitMessage'])->middleware(['throttle:8,60', 'recaptcha:contact']);
        Route::get('businesses/{slug}/booking-availability', [Dir::class, 'bookingAvailability']);
        Route::post('businesses/{slug}/bookings', [Dir::class, 'submitBooking'])->middleware(['throttle:8,60', 'recaptcha:booking']);
        Route::post('reports', [Dir::class, 'report'])->middleware(['throttle:10,60', 'recaptcha:report']);
        Route::get('locations/regions', [Dir::class, 'regions']);
        Route::get('locations/regions/{slug}/provinces', [Dir::class, 'provinces']);
        Route::get('locations/provinces/{slug}/municipalities', [Dir::class, 'municipalities']);
        Route::get('locations/search', [Dir::class, 'locationSearch']);
        Route::get('landing/{categorySlug}/{locationSlug}', [Dir::class, 'landing']);
        Route::get('pages/{slug}', [Dir::class, 'page']);
        Route::get('banners', [Dir::class, 'banners']);
        Route::post('newsletter/subscribe', [NewsletterController::class, 'subscribe'])->middleware(['throttle:8,60', 'recaptcha:newsletter']);
        Route::post('contact', [\App\Http\Controllers\Api\V1\Public\ContactController::class, 'submit'])
            ->middleware(['throttle:8,60', 'recaptcha:contact']);
    });

    // ---------- attivita' dell'utente ----------
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('businesses', [BusinessesController::class, 'index']);
        Route::post('businesses/onboarding-shell', [BusinessesController::class, 'onboardingShell'])->middleware('throttle:10,60');
        Route::post('businesses', [BusinessesController::class, 'store'])->middleware('throttle:10,60');
        Route::post('invitations/{token}/accept', [BusinessesController::class, 'acceptInvitation']);

        // area gestionale: richiede l'header X-Business-Id
        Route::middleware('tenant')->group(function () {
            Route::get('businesses/{id}', [BusinessesController::class, 'show']);
            Route::post('businesses/{id}/submit', [BusinessesController::class, 'submit'])->middleware(['perm:business.publication.manage', 'subscription']);
            Route::post('businesses/{id}/unpublish', [BusinessesController::class, 'unpublish'])->middleware(['perm:business.publication.manage', 'subscription']);
            Route::get('businesses/{id}/revisions', [BusinessesController::class, 'revisions']);
            // team dell'attivita': solo staff di piattaforma (admin/editor). Il livello user non elenca ne' gestisce i membri.
            Route::middleware('level:admin,editor')->group(function () {
                Route::get('businesses/{id}/members', [BusinessesController::class, 'members']);
                Route::post('businesses/{id}/invitations', [BusinessesController::class, 'invite'])->middleware('perm:business.members.manage');
                Route::put('businesses/{id}/members/{userId}', [BusinessesController::class, 'updateMember'])->middleware('perm:business.members.manage');
                Route::delete('businesses/{id}/members/{userId}', [BusinessesController::class, 'removeMember'])->middleware('perm:business.members.manage');
            });

            Route::prefix('business')->group(function () {
                Route::get('dashboard', [BA::class, 'dashboard']);
                Route::get('profile', [BA::class, 'profile']);
                Route::put('profile', [BA::class, 'updateProfile'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::put('settings', [BA::class, 'updateSettings'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::post('ai/suggest', [BA::class, 'aiSuggest'])->middleware(['perm:business.profile.update', 'subscription', 'throttle:20,60']);
                Route::get('fiscal', [BA::class, 'fiscal']);
                Route::put('fiscal', [BA::class, 'updateFiscal'])->middleware(['perm:business.billing.manage', 'subscription']);
                Route::get('seo', [BA::class, 'seo']);
                Route::put('seo', [BA::class, 'updateSeo'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::get('publication', [BA::class, 'publication']);
                Route::put('publication', [BA::class, 'updatePublication'])->middleware(['perm:business.publication.manage', 'subscription']);
                Route::get('contacts', [BA::class, 'contacts']);
                Route::put('contacts', [BA::class, 'updateContacts'])->middleware(['perm:business.contacts.update', 'subscription']);
                Route::get('opening-hours', [BA::class, 'openingHours']);
                Route::put('opening-hours', [BA::class, 'updateOpeningHours'])->middleware(['perm:business.contacts.update', 'subscription']);
                Route::get('special-hours', [BA::class, 'specialHours']);
                Route::put('special-hours', [BA::class, 'updateSpecialHours'])->middleware(['perm:business.contacts.update', 'subscription']);
                Route::get('categories', [BA::class, 'categories']);
                Route::put('categories', [BA::class, 'updateCategories'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::get('attributes', [BA::class, 'attributes']);
                Route::get('attributes/available', [BA::class, 'availableAttributes']);
                Route::put('attributes', [BA::class, 'updateAttributes'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::put('tags', [BA::class, 'updateTags'])->middleware(['perm:business.profile.update', 'subscription']);
                Route::get('social-links', [BA::class, 'socialLinks']);
                Route::put('social-links', [BA::class, 'updateSocialLinks'])->middleware(['perm:business.contacts.update', 'subscription']);

                Route::get('locations', [BA::class, 'locations']);
                Route::post('locations', [BA::class, 'storeLocation'])->middleware(['perm:business.locations.manage', 'subscription']);
                Route::get('locations/{locationId}', [BA::class, 'showLocation']);
                Route::put('locations/{locationId}', [BA::class, 'updateLocation'])->middleware(['perm:business.locations.manage', 'subscription']);
                Route::delete('locations/{locationId}', [BA::class, 'destroyLocation'])->middleware(['perm:business.locations.manage', 'subscription']);

                foreach (['services', 'products'] as $kind) {
                    Route::get($kind, [BA::class, 'catalogIndex']);
                    Route::post($kind, [BA::class, 'catalogStore'])->middleware(['perm:business.catalog.manage', 'subscription']);
                    Route::put("$kind/reorder", [BA::class, 'catalogReorder'])->middleware(['perm:business.catalog.manage', 'subscription']);
                    Route::put("$kind/{itemId}", [BA::class, 'catalogUpdate'])->middleware(['perm:business.catalog.manage', 'subscription']);
                    Route::delete("$kind/{itemId}", [BA::class, 'catalogDestroy'])->middleware(['perm:business.catalog.manage', 'subscription']);
                }
                Route::post('products/import', [BA::class, 'catalogImport'])->middleware(['perm:business.catalog.manage', 'subscription']);

                Route::get('media', [BA::class, 'mediaIndex']);
                Route::post('media', [BA::class, 'mediaUpload'])->middleware(['perm:business.media.manage', 'subscription']);
                Route::post('media/embed', [BA::class, 'mediaEmbed'])->middleware(['perm:business.media.manage', 'subscription']);
                Route::put('media/reorder', [BA::class, 'mediaReorder'])->middleware(['perm:business.media.manage', 'subscription']);
                Route::put('media/{mediaId}', [BA::class, 'mediaUpdate'])->middleware(['perm:business.media.manage', 'subscription']);
                Route::delete('media/{mediaId}', [BA::class, 'mediaDestroy'])->middleware(['perm:business.media.manage', 'subscription']);

                Route::get('reviews', [BA::class, 'reviews']);
                Route::post('reviews/{reviewId}/reply', [BA::class, 'replyReview'])->middleware('perm:business.reviews.reply');
                Route::post('reviews/{reviewId}/report', [BA::class, 'reportReview'])->middleware('perm:business.reviews.reply');

                Route::middleware('perm:business.stats.view')->group(function () {
                    Route::get('statistics/summary', [BA::class, 'statsSummary']);
                    Route::get('statistics/timeseries', [BA::class, 'statsTimeseries']);
                    Route::get('statistics/export', [BA::class, 'statsExport']);
                });

                // ---- livello "user": dati della propria attivita' (membership verificata da "tenant")
                Route::get('engagement/summary', [EN::class, 'summary']);
                Route::get('analytics', [EN::class, 'analytics'])->middleware('perm:business.stats.view');

                Route::middleware('perm:business.messages.manage')->group(function () {
                    Route::get('messages', [EN::class, 'messages']);
                    Route::get('messages/{messageId}', [EN::class, 'message'])->whereNumber('messageId');
                    Route::put('messages/{messageId}', [EN::class, 'updateMessage'])->whereNumber('messageId');
                    Route::post('messages/{messageId}/replies', [EN::class, 'replyMessage'])->whereNumber('messageId');
                });
                Route::middleware('perm:business.orders.manage')->group(function () {
                    Route::get('orders', [EN::class, 'orders']);
                    Route::get('orders/{orderId}', [EN::class, 'order'])->whereNumber('orderId');
                    Route::put('orders/{orderId}/status', [EN::class, 'updateOrderStatus'])->whereNumber('orderId');
                });
                Route::middleware('perm:business.bookings.manage')->group(function () {
                    Route::get('bookings/settings', [EN::class, 'bookingSettings']);
                    Route::put('bookings/settings', [EN::class, 'updateBookingSettings']);
                    Route::get('bookings', [EN::class, 'bookings']);
                    Route::post('bookings', [EN::class, 'storeBooking']);
                    Route::put('bookings/{bookingId}', [EN::class, 'updateBooking'])->whereNumber('bookingId');
                    Route::delete('bookings/{bookingId}', [EN::class, 'destroyBooking'])->whereNumber('bookingId');
                });
                Route::middleware('perm:business.coupons.manage')->group(function () {
                    Route::get('coupons', [EN::class, 'coupons']);
                    Route::post('coupons', [EN::class, 'storeCoupon']);
                    Route::put('coupons/{couponId}', [EN::class, 'updateCoupon'])->whereNumber('couponId');
                    Route::delete('coupons/{couponId}', [EN::class, 'destroyCoupon'])->whereNumber('couponId');
                });
                Route::get('followers', [EN::class, 'followers']);
                Route::get('updates', [EN::class, 'updates']);
                Route::middleware('perm:business.updates.publish')->group(function () {
                    Route::post('updates', [EN::class, 'storeUpdate']);
                    Route::delete('updates/{updateId}', [EN::class, 'destroyUpdate'])->whereNumber('updateId');
                });
            });
        });
    });

    // ---------- follow: disponibile a cliente e titolare (user) ----------
    Route::prefix('me')->middleware(['auth:sanctum', 'level:customer,user'])->group(function () {
        Route::get('follows', [CA::class, 'follows']);
        Route::post('follows', [CA::class, 'follow'])->middleware('throttle:60,1');
        Route::get('follows/status', [CA::class, 'followStatus']);
        Route::put('follows/{businessId}', [CA::class, 'updateFollow'])->whereNumber('businessId');
        Route::delete('follows/{businessId}', [CA::class, 'unfollow'])->whereNumber('businessId');
    });

    // ---------- area riservata cliente: anche i titolari (user) possono seguire/ordinare da altre schede ----------
    Route::prefix('me')->middleware(['auth:sanctum', 'level:customer,user'])->group(function () {
        Route::get('dashboard', [CA::class, 'dashboard']);
        Route::get('statistics', [CA::class, 'statistics']);
        Route::get('analytics', [CA::class, 'analytics']);
        Route::get('updates', [CA::class, 'updates']);
        Route::get('coupons', [CA::class, 'coupons']);
        Route::get('messages', [CA::class, 'messages']);
        Route::get('messages/{messageId}', [CA::class, 'message'])->whereNumber('messageId');
        Route::post('messages/{messageId}/replies', [CA::class, 'replyMessage'])->whereNumber('messageId')->middleware('throttle:20,1');
        Route::get('orders', [CA::class, 'orders']);
        Route::post('orders', [CA::class, 'placeOrder'])->middleware('throttle:10,1');
        Route::get('orders/{orderId}', [CA::class, 'order'])->whereNumber('orderId');
        Route::post('orders/{orderId}/cancel', [CA::class, 'cancelOrder'])->whereNumber('orderId');
    });

    require __DIR__.'/api_builder.php';
    require __DIR__.'/api_billing.php';
    require __DIR__.'/api_admin.php';
});
