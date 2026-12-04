<?php

use App\Http\Controllers\Api\V1\Admin\AdminController as A;
use App\Http\Controllers\Api\V1\Admin\AdminSettingsController as S;
use App\Http\Controllers\Api\V1\Admin\AdminEngagementController as AE;
use App\Http\Controllers\Api\V1\Admin\EditorAccessController as EA;
use Illuminate\Support\Facades\Route;

// ---------- Backoffice ----------
// accesso: livelli admin ed editor (ruoli admin, super_admin legacy, editor e ruoli personalizzati) + 2FA se richiesta;
// ogni voce richiede il permesso granulare corrispondente E la voce di sidebar abilitata (section:...):
// l'admin le ha tutte, l'editor quelle non limitate dall'admin (Backoffice > Accessi editor).
Route::prefix('admin')->middleware(['auth:sanctum', 'platform', 'admin2fa'])->group(function () {
    Route::get('dashboard', [A::class, 'dashboard'])->middleware(['aperm:admin.dashboard.view', 'section:dashboard,statistiche']);
    Route::get('analytics', [A::class, 'analytics'])->middleware(['aperm:admin.dashboard.view', 'section:analytics']);
    Route::post('analytics/reset', [A::class, 'resetAnalytics'])->middleware(['aperm:admin.dashboard.view', 'section:analytics']);

    // ---- livelli di accesso: voci di sidebar abilitate per gli editor (solo livello admin)
    Route::middleware('level:admin')->group(function () {
        Route::get('editor-access', [EA::class, 'index']);
        Route::put('editor-access/roles/{roleId}', [EA::class, 'updateRole'])->whereNumber('roleId');
        Route::put('editor-access/users/{userId}', [EA::class, 'updateUser'])->whereNumber('userId');
    });

    Route::middleware(['aperm:admin.businesses.manage', 'section:attivita'])->group(function () {
        Route::get('businesses/{id}/messages/{messageId}', [AE::class, 'messageThread'])->whereNumber('id')->whereNumber('messageId');
        Route::post('businesses/{id}/messages/{messageId}/replies', [AE::class, 'replyMessage'])->whereNumber('id')->whereNumber('messageId');
        Route::get('businesses/{id}/bookings', [AE::class, 'bookings'])->whereNumber('id');
        Route::post('businesses/{id}/bookings', [AE::class, 'storeBooking'])->whereNumber('id');
        Route::put('businesses/{id}/bookings/{bookingId}', [AE::class, 'updateBooking'])->whereNumber('id')->whereNumber('bookingId');
        Route::delete('businesses/{id}/bookings/{bookingId}', [AE::class, 'destroyBooking'])->whereNumber('id')->whereNumber('bookingId');

        Route::get('businesses', [A::class, 'businesses']);
        Route::post('businesses/bulk', [A::class, 'bulk']);
        Route::post('businesses/bulk-delete', [A::class, 'bulkDeleteBusinesses']);
        Route::get('businesses/{id}', [A::class, 'business'])->whereNumber('id');
        Route::put('businesses/{id}', [A::class, 'updateBusiness'])->whereNumber('id');
        Route::delete('businesses/{id}', [A::class, 'destroyBusiness'])->whereNumber('id');
        Route::post('businesses/{id}/media', [A::class, 'businessMediaUpload'])->whereNumber('id');
        Route::get('businesses/{id}/messages', [A::class, 'businessMessages'])->whereNumber('id');
        Route::put('businesses/{id}/messages/{messageId}', [A::class, 'updateBusinessMessage'])->whereNumber('id')->whereNumber('messageId');
        Route::get('businesses/{id}/products', [A::class, 'businessProducts'])->whereNumber('id');
        Route::post('businesses/{id}/products', [A::class, 'storeBusinessProduct'])->whereNumber('id');
        Route::post('businesses/{id}/products/import', [A::class, 'importBusinessProducts'])->whereNumber('id');
        Route::put('businesses/{id}/products/{productId}', [A::class, 'updateBusinessProduct'])->whereNumber('id')->whereNumber('productId');
        Route::delete('businesses/{id}/products/{productId}', [A::class, 'destroyBusinessProduct'])->whereNumber('id')->whereNumber('productId');
        Route::post('businesses/{id}/{action}', [A::class, 'businessAction'])->whereIn('action', ['suspend', 'activate', 'verify', 'publish', 'reject']);
        Route::put('businesses/{id}/feature-overrides', [A::class, 'featureOverrides']);
    });

    Route::middleware(['aperm:admin.catalog.manage', 'section:categorie'])->group(function () {
        Route::put('categories/reorder', [A::class, 'reorderCategories']);
        Route::post('categories/{itemId}/image', [A::class, 'uploadCategoryImage'])->whereNumber('itemId');
        Route::delete('categories/{itemId}/image', [A::class, 'deleteCategoryImage'])->whereNumber('itemId');
        Route::get('locations/regions', [A::class, 'regions']);
        Route::get('locations/provinces', [A::class, 'provinces']);
        Route::get('locations/municipalities', [A::class, 'municipalities']);
        Route::put('locations/municipalities/{itemId}', [A::class, 'updateMunicipality']);
    });
    $crud = implode('|', array_keys(\App\Http\Middleware\RequireResourcePermission::MAP));
    Route::middleware(\App\Http\Middleware\RequireResourcePermission::class)->group(function () use ($crud) {
        Route::post('banners/{itemId}/image', [A::class, 'uploadBannerImage'])->whereNumber('itemId');
        Route::get('{resource}', [A::class, 'crudIndex'])->where('resource', $crud);
        Route::post('{resource}', [A::class, 'crudStore'])->where('resource', $crud);
        Route::get('{resource}/{itemId}', [A::class, 'crudShow'])->where('resource', $crud)->whereNumber('itemId');
        Route::put('{resource}/{itemId}', [A::class, 'crudUpdate'])->where('resource', $crud)->whereNumber('itemId');
        Route::delete('{resource}/{itemId}', [A::class, 'crudDestroy'])->where('resource', $crud)->whereNumber('itemId');
    });

    Route::middleware(['aperm:admin.users.manage', 'section:utenti', 'level:admin'])->group(function () {
        Route::get('users', [A::class, 'users']);
        Route::post('users', [S::class, 'storeUser']);
        Route::post('users/bulk-delete', [S::class, 'bulkDestroyUsers']);
        Route::get('users/{userId}', [A::class, 'user'])->whereNumber('userId');
        Route::put('users/{userId}', [A::class, 'updateUser'])->whereNumber('userId');
        Route::delete('users/{userId}', [S::class, 'destroyUser'])->whereNumber('userId');
        Route::delete('users/{userId}/businesses/{businessId}', [A::class, 'detachUserBusiness'])->whereNumber('userId')->whereNumber('businessId');
        Route::post('users/{userId}/avatar', [A::class, 'uploadUserAvatar'])->whereNumber('userId');
        Route::delete('users/{userId}/avatar', [A::class, 'deleteUserAvatar'])->whereNumber('userId');
    });

    Route::middleware(['aperm:admin.billing.manage', 'section:abbonamenti'])->group(function () {
        Route::get('subscriptions', [A::class, 'subscriptions']);
        Route::put('subscriptions/{subscriptionId}', [A::class, 'updateSubscription'])->whereNumber('subscriptionId');
        Route::post('subscriptions/bulk-delete', [A::class, 'bulkDeleteSubscriptions']);
        Route::post('subscriptions/{subscriptionId}/cancel', [A::class, 'cancelSubscription'])->whereNumber('subscriptionId');
        Route::post('subscriptions/{subscriptionId}/cancel-at-period-end', [A::class, 'cancelSubscriptionAtPeriodEnd'])->whereNumber('subscriptionId');
        Route::delete('subscriptions/{subscriptionId}', [A::class, 'destroySubscription'])->whereNumber('subscriptionId');
        Route::get('subscriptions/{subscriptionId}/invoice/pdf', [A::class, 'subscriptionInvoicePdf'])->whereNumber('subscriptionId');
        Route::get('payments', [A::class, 'payments']);
        Route::get('invoices', [A::class, 'invoices']);
        Route::post('payments/{paymentId}/refund', [A::class, 'refund'])->whereNumber('paymentId');
    });

    Route::middleware('aperm:admin.moderation.manage')->group(function () {
        Route::get('reviews', [A::class, 'reviews'])->middleware('section:recensioni');
        Route::post('reviews/{reviewId}/moderate', [A::class, 'moderateReview'])->middleware('section:recensioni');
        Route::get('reports', [A::class, 'reports'])->middleware('section:ticket');
        Route::put('reports/{reportId}', [A::class, 'updateReport'])->middleware('section:ticket');
        Route::get('websites', [A::class, 'websites'])->middleware('section:siti');
        Route::post('websites/{websiteId}/suspend', [A::class, 'suspendWebsite'])->middleware('section:siti');
    });

    Route::middleware('aperm:admin.audit.view')->group(function () {
        Route::get('search-logs', [A::class, 'searchLogs'])->middleware('section:analytics,audit');
        Route::get('audit-logs', [A::class, 'auditLogs'])->middleware('section:audit');
    });

    Route::get('plans', [A::class, 'plans'])->middleware(['aperm:admin.plans.manage,admin.billing.manage', 'section:piani,abbonamenti']);
    Route::get('features', [A::class, 'features'])->middleware(['aperm:admin.plans.manage', 'section:piani']);

    // ruoli e permessi: gestione riservata al livello admin (gli editor non possono modificare i propri limiti)
    Route::middleware(['aperm:admin.roles.manage', 'level:admin'])->group(function () {
        Route::get('roles', [S::class, 'roles']);
        Route::get('permissions', [S::class, 'permissions']);
        Route::post('roles', [S::class, 'storeRole']);
        Route::put('roles/{roleId}', [S::class, 'updateRole']);
        Route::delete('roles/{roleId}', [S::class, 'destroyRole']);
    });

    // Impostazioni complete: solo admin (section impostazioni e' ADMIN_ONLY). Edit home resta delegabile.
    Route::middleware(['aperm:admin.settings.manage', 'section:impostazioni,edit-home'])->group(function () {
        Route::get('settings', [S::class, 'index']);
        Route::put('settings', [S::class, 'update']);
        Route::post('settings/media', [S::class, 'upload']);
        Route::post('settings/partner-media', [S::class, 'uploadPartner'])->middleware('section:impostazioni');
        Route::post('settings/test/{channel}', [S::class, 'test'])->whereIn('channel', ['mail', 'telegram', 'whatsapp', 'newsletter', 'openai', 'stripe'])->middleware(['throttle:10,1', 'section:impostazioni']);
        Route::get('settings/database', [S::class, 'database'])->middleware('section:impostazioni');
        Route::put('settings/database', [S::class, 'updateDatabase'])->middleware(['throttle:10,1', 'section:impostazioni']);
        Route::post('settings/database/test', [S::class, 'testDatabase'])->middleware(['throttle:10,1', 'section:impostazioni']);
    });

    // listino e funzionalita' dei piani: livello admin, oppure editor con la voce "Piani" abilitata e il permesso piani
    Route::middleware(['aperm:admin.plans.manage', 'section:piani'])->group(function () {
        Route::post('features', [A::class, 'storeFeature']);
        Route::put('plans/{planId}', [A::class, 'updatePlan']);
        Route::put('plans/{planId}/features', [A::class, 'updatePlanFeatures']);
    });
    // import massivo dei comuni ISTAT: solo livello admin
    Route::post('locations/import', [A::class, 'importLocations'])->middleware('level:admin');
});
