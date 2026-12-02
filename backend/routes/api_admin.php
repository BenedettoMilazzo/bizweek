<?php

use App\Http\Controllers\Api\V1\Admin\AdminController as A;
use App\Http\Controllers\Api\V1\Admin\AdminSettingsController as S;
use Illuminate\Support\Facades\Route;

// ---------- Backoffice ----------
// accesso: qualsiasi ruolo di piattaforma (super_admin, admin, ruoli personalizzati) + 2FA se richiesta da Impostazioni > Sicurezza;
// ogni sezione richiede il permesso granulare corrispondente (il super admin li ha tutti).
Route::prefix('admin')->middleware(['auth:sanctum', 'platform', 'admin2fa'])->group(function () {
    Route::get('dashboard', [A::class, 'dashboard'])->middleware('aperm:admin.dashboard.view');
    Route::get('analytics', [A::class, 'analytics'])->middleware('aperm:admin.dashboard.view');
    Route::post('analytics/reset', [A::class, 'resetAnalytics'])->middleware('aperm:admin.dashboard.view');

    Route::middleware('aperm:admin.businesses.manage')->group(function () {
        Route::get('businesses', [A::class, 'businesses']);
        Route::post('businesses/bulk', [A::class, 'bulk']);
        Route::get('businesses/{id}', [A::class, 'business'])->whereNumber('id');
        Route::put('businesses/{id}', [A::class, 'updateBusiness'])->whereNumber('id');
        Route::post('businesses/{id}/media', [A::class, 'businessMediaUpload'])->whereNumber('id');
        Route::get('businesses/{id}/messages', [A::class, 'businessMessages'])->whereNumber('id');
        Route::put('businesses/{id}/messages/{messageId}', [A::class, 'updateBusinessMessage'])->whereNumber('id')->whereNumber('messageId');
        Route::get('businesses/{id}/products', [A::class, 'businessProducts'])->whereNumber('id');
        Route::post('businesses/{id}/products', [A::class, 'storeBusinessProduct'])->whereNumber('id');
        Route::put('businesses/{id}/products/{productId}', [A::class, 'updateBusinessProduct'])->whereNumber('id')->whereNumber('productId');
        Route::delete('businesses/{id}/products/{productId}', [A::class, 'destroyBusinessProduct'])->whereNumber('id')->whereNumber('productId');
        Route::post('businesses/{id}/{action}', [A::class, 'businessAction'])->whereIn('action', ['suspend', 'activate', 'verify', 'publish', 'reject']);
        Route::put('businesses/{id}/feature-overrides', [A::class, 'featureOverrides']);
    });

    Route::middleware('aperm:admin.catalog.manage')->group(function () {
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
        Route::get('{resource}', [A::class, 'crudIndex'])->where('resource', $crud);
        Route::post('{resource}', [A::class, 'crudStore'])->where('resource', $crud);
        Route::get('{resource}/{itemId}', [A::class, 'crudShow'])->where('resource', $crud)->whereNumber('itemId');
        Route::put('{resource}/{itemId}', [A::class, 'crudUpdate'])->where('resource', $crud)->whereNumber('itemId');
        Route::delete('{resource}/{itemId}', [A::class, 'crudDestroy'])->where('resource', $crud)->whereNumber('itemId');
    });

    Route::middleware('aperm:admin.users.manage')->group(function () {
        Route::get('users', [A::class, 'users']);
        Route::post('users', [S::class, 'storeUser']);
        Route::post('users/bulk-delete', [S::class, 'bulkDestroyUsers']);
        Route::get('users/{userId}', [A::class, 'user'])->whereNumber('userId');
        Route::put('users/{userId}', [A::class, 'updateUser'])->whereNumber('userId');
        Route::delete('users/{userId}', [S::class, 'destroyUser'])->whereNumber('userId');
        Route::post('users/{userId}/avatar', [A::class, 'uploadUserAvatar'])->whereNumber('userId');
        Route::delete('users/{userId}/avatar', [A::class, 'deleteUserAvatar'])->whereNumber('userId');
    });

    Route::middleware('aperm:admin.billing.manage')->group(function () {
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
        Route::get('reviews', [A::class, 'reviews']);
        Route::post('reviews/{reviewId}/moderate', [A::class, 'moderateReview']);
        Route::get('reports', [A::class, 'reports']);
        Route::put('reports/{reportId}', [A::class, 'updateReport']);
        Route::get('websites', [A::class, 'websites']);
        Route::post('websites/{websiteId}/suspend', [A::class, 'suspendWebsite']);
    });

    Route::middleware('aperm:admin.audit.view')->group(function () {
        Route::get('search-logs', [A::class, 'searchLogs']);
        Route::get('audit-logs', [A::class, 'auditLogs']);
    });

    Route::get('plans', [A::class, 'plans'])->middleware('aperm:admin.plans.manage,admin.billing.manage');
    Route::get('features', [A::class, 'features'])->middleware('aperm:admin.plans.manage');

    Route::middleware('aperm:admin.roles.manage')->group(function () {
        Route::get('roles', [S::class, 'roles']);
        Route::get('permissions', [S::class, 'permissions']);
        Route::post('roles', [S::class, 'storeRole']);
        Route::put('roles/{roleId}', [S::class, 'updateRole']);
        Route::delete('roles/{roleId}', [S::class, 'destroyRole']);
    });

    Route::middleware('aperm:admin.settings.manage')->group(function () {
        Route::get('settings', [S::class, 'index']);
        Route::put('settings', [S::class, 'update']);
        Route::post('settings/media', [S::class, 'upload']);
        Route::post('settings/partner-media', [S::class, 'uploadPartner']);
        Route::post('settings/test/{channel}', [S::class, 'test'])->whereIn('channel', ['mail', 'telegram', 'whatsapp', 'newsletter', 'openai', 'stripe'])->middleware('throttle:10,1');
    });

    // operazioni economiche e di catalogo piani: riservate al super admin
    Route::middleware('platform:super_admin')->group(function () {
        Route::put('plans/{planId}', [A::class, 'updatePlan']);
        Route::put('plans/{planId}/features', [A::class, 'updatePlanFeatures']);
        Route::post('locations/import', [A::class, 'importLocations']);
    });
});
