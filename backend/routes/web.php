<?php

use App\Http\Controllers\Web\SiteController;
use Illuminate\Support\Facades\Route;

/*
| Rotte web: il backend serve solo l'HTML dei siti creati con il Website Builder
| (il portale pubblico e' l'app Angular Universal in frontend/).
*/
Route::post('/sites/{slug}/_site/forms/{componentId}', fn (\Illuminate\Http\Request $r, string $slug, string $componentId) => app(SiteController::class)->form($r, $componentId, $slug))->middleware('throttle:5,10');
Route::post('/sites/{slug}/_site/events', fn (\Illuminate\Http\Request $r, string $slug) => app(SiteController::class)->event($r, $slug))->middleware('throttle:120,1');
Route::post('/_site/forms/{componentId}', [SiteController::class, 'form'])->middleware('throttle:5,10');
Route::post('/_site/events', [SiteController::class, 'event'])->middleware('throttle:120,1');
Route::get('/sites/{slug}/{path?}', [SiteController::class, 'local'])->where('path', '.*')->middleware('throttle:public');
Route::get('/preview/{token}/{path?}', [SiteController::class, 'preview'])->where('path', '.*')->middleware('throttle:public');

// qualsiasi altro host (sottodominio {slug}.insegna.site o dominio personalizzato verificato) => sito pubblicato
Route::get('/{path?}', function (\Illuminate\Http\Request $r, ?string $path = null) {
    if (in_array($r->getHost(), config('insegna.portal_hosts'), true)) {
        if ($path === null || $path === '') {
            return response()->json(['name' => 'Insegna API', 'docs' => url('/api/v1/openapi.yaml'), 'health' => url('/api/v1/health')]);
        }
        abort(404);
    }
    return app(SiteController::class)->host($r, $path);
})->where('path', '.*')->middleware('throttle:public');
