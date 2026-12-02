<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Header di sicurezza per le risposte API (le pagine dei siti impostano i propri in SiteController). */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        $h = $response->headers;
        $h->set('X-Content-Type-Options', 'nosniff');
        $h->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        if (! $h->has('X-Frame-Options') && ! $h->has('Content-Security-Policy')) {
            $h->set('X-Frame-Options', 'DENY');
        }
        if (str_starts_with((string) $h->get('Content-Type'), 'application/json')) {
            $h->set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
            $h->set('Cache-Control', $h->get('Cache-Control') && $request->isMethod('GET') && str_contains($request->path(), 'v1/public') ? $h->get('Cache-Control') : 'no-store, private');
        }
        if ($request->isSecure()) {
            $h->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }
        $h->remove('X-Powered-By');
        return $response;
    }
}
