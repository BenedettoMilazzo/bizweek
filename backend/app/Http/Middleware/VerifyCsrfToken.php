<?php

namespace App\Http\Middleware;

use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken as Middleware;

class VerifyCsrfToken extends Middleware
{
    /**
     * The URIs that should be excluded from CSRF verification.
     *
     * @var array<int, string>
     */
    protected $except = [
        // endpoint dei siti pubblicati (nessuna sessione: protetti da honeypot e rate limit)
        '_site/*',
        'sites/*/_site/*',
        //
    ];
}
