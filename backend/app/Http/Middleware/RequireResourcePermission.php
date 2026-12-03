<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

/** Archivi generici del backoffice: permesso richiesto in base alla risorsa ({resource}). */
class RequireResourcePermission
{
    public const MAP = [
        'categories' => 'admin.catalog.manage', 'attributes' => 'admin.catalog.manage', 'tags' => 'admin.catalog.manage',
        'cms-pages' => 'admin.content.manage', 'banners' => 'admin.content.manage', 'featured-placements' => 'admin.content.manage',
        'templates' => 'admin.content.manage', 'redirects' => 'admin.content.manage', 'promotions' => 'admin.billing.manage',
    ];

    public function handle(Request $request, Closure $next)
    {
        $resource = $request->route('resource');
        $perm = self::MAP[$resource] ?? null;
        if (! $perm || ! $request->user()?->hasPlatformPermission($perm)) {
            throw new AuthorizationException('Permesso mancante: '.($perm ?? 'risorsa'));
        }
        $section = \App\Support\Access\AdminSections::RESOURCE_SECTION[$resource] ?? null;
        if (! $section || ! app(\App\Services\Access\SectionAccessService::class)->can($request->user(), $section)) {
            throw new AuthorizationException('Sezione non abilitata per il tuo account: '.($section ?? $resource));
        }
        return $next($request);
    }
}
