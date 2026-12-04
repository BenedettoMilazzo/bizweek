<?php

use App\Http\Controllers\Api\V1\Billing\SubscriptionController as S;
use Illuminate\Support\Facades\Route;

// piani pubblici (pagina prezzi): nessuna autenticazione
Route::get('subscription/plans', [S::class, 'plans'])->middleware('throttle:public');

// webhook del gateway di pagamento (firma verificata nel controller)
Route::post('webhooks/payments/{gateway}', [S::class, 'webhook'])->middleware('throttle:300,1');

Route::middleware(['auth:sanctum', 'tenant'])->prefix('subscription')->group(function () {
    Route::get('current', [S::class, 'current']);
    Route::get('features', [S::class, 'features']);
    Route::middleware('perm:business.billing.manage')->group(function () {
        Route::post('checkout', [S::class, 'checkout']);
        Route::post('confirm', [S::class, 'confirm']);
        Route::post('change-plan', [S::class, 'changePlan']);
        Route::post('cancel', [S::class, 'cancel']);
        Route::post('resume', [S::class, 'resume']);
        Route::post('billing-portal', [S::class, 'portal']);
        Route::get('payments', [S::class, 'payments']);
        Route::get('invoices', [S::class, 'invoices']);
        Route::get('invoices/{invoiceId}/pdf', [S::class, 'invoicePdf']);
    });
});
