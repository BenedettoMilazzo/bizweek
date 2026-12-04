<?php

use App\Http\Controllers\Api\V1\Builder\BuilderMetaController as Meta;
use App\Http\Controllers\Api\V1\Builder\WebsitesController as W;
use App\Http\Controllers\Api\V1\Public\WebsitePublicController as Pub;
use Illuminate\Support\Facades\Route;

// ---------- Website Builder: pubblico ----------
Route::prefix('public')->middleware('throttle:public')->group(function () {
    Route::get('websites/resolve', [Pub::class, 'resolve']);
    Route::get('websites/{slug}', [Pub::class, 'show']);
    Route::post('websites/{slug}/forms/{componentId}', [Pub::class, 'submit'])->middleware('throttle:5,10');
    Route::get('preview/{token}', [Pub::class, 'preview']);
    Route::get('domains/ask', [Pub::class, 'ask']);
});

// ---------- Website Builder: area aziendale (X-Business-Id) ----------
Route::middleware(['auth:sanctum', 'tenant'])->group(function () {
    Route::get('builder/components', [Meta::class, 'components']);
    Route::get('builder/section-presets', [Meta::class, 'sectionPresets']);
    Route::get('builder/section-presets/{id}', [Meta::class, 'sectionPreset'])->where('id', '[a-z0-9-]+');
    Route::get('builder/schema', [Meta::class, 'schema']);
    Route::get('builder/templates', [Meta::class, 'templates']);
    Route::get('builder/templates/{code}', [Meta::class, 'template']);
    Route::get('builder/data-sources', [Meta::class, 'dataSources']);

    Route::get('websites', [W::class, 'index']);
    Route::get('websites/{id}', [W::class, 'show'])->whereNumber('id');
    Route::get('websites/{id}/theme', [W::class, 'theme']);
    Route::get('websites/{id}/pages', [W::class, 'pages']);
    Route::get('websites/{id}/pages/{pageId}', [W::class, 'showPage'])->whereNumber('pageId');
    Route::get('websites/{id}/pages/{pageId}/history', [W::class, 'history']);
    Route::get('websites/{id}/versions', [W::class, 'versions']);
    Route::get('websites/{id}/versions/{versionId}', [W::class, 'version']);

    Route::middleware(['perm:business.website.edit', 'feature:builder.enabled'])->group(function () {
        Route::post('websites', [W::class, 'store']);
        Route::put('websites/{id}', [W::class, 'update']);
        Route::put('websites/{id}/theme', [W::class, 'updateTheme']);
        Route::post('websites/{id}/apply-template', [W::class, 'applyTemplate']);
        Route::post('websites/{id}/pages', [W::class, 'storePage']);
        Route::put('websites/{id}/pages/reorder', [W::class, 'reorderPages']);
        Route::put('websites/{id}/pages/{pageId}', [W::class, 'updatePage'])->whereNumber('pageId');
        Route::delete('websites/{id}/pages/{pageId}', [W::class, 'destroyPage']);
        Route::put('websites/{id}/pages/{pageId}/content', [W::class, 'saveContent']);
        Route::post('websites/{id}/pages/{pageId}/duplicate', [W::class, 'duplicatePage']);
        Route::post('websites/{id}/pages/{pageId}/history/{revision}/restore', [W::class, 'restoreRevision']);
        Route::post('websites/{id}/preview', [W::class, 'preview']);
        Route::put('websites/{id}/ftp', [W::class, 'saveFtp']);
        Route::post('websites/{id}/ftp-test', [W::class, 'testFtp']);
        Route::get('websites/{id}/form-submissions', [W::class, 'submissions']);
        Route::put('websites/{id}/form-submissions/{submissionId}', [W::class, 'updateSubmission']);
        Route::get('websites/{id}/redirects', [W::class, 'redirects']);
        Route::post('websites/{id}/redirects', [W::class, 'storeRedirect']);
        Route::delete('websites/{id}/redirects/{redirectId}', [W::class, 'destroyRedirect']);
    });
    Route::middleware(['perm:business.website.publish', 'feature:builder.enabled'])->group(function () {
        Route::post('websites/{id}/publish', [W::class, 'publish']);
        Route::post('websites/{id}/publish-ftp', [W::class, 'publishFtp']);
        Route::post('websites/{id}/unpublish', [W::class, 'unpublish']);
        Route::post('websites/{id}/versions/{versionId}/restore', [W::class, 'restoreVersion']);
        Route::delete('websites/{id}', [W::class, 'destroy']);
    });
    Route::middleware(['perm:business.domains.manage', 'feature:builder.enabled'])->group(function () {
        Route::get('websites/{id}/domains', [W::class, 'domains']);
        Route::post('websites/{id}/domains', [W::class, 'storeDomain']);
        Route::get('websites/{id}/domains/{domainId}', [W::class, 'showDomain']);
        Route::delete('websites/{id}/domains/{domainId}', [W::class, 'destroyDomain']);
        Route::post('websites/{id}/domains/{domainId}/verify', [W::class, 'verifyDomain']);
        Route::post('websites/{id}/domains/{domainId}/primary', [W::class, 'primaryDomain']);
    });
});
