<?php

return [
    'paths' => ['api/*'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    // origini ammesse: frontend Angular (FRONTEND_URL) + eventuali extra separati da virgola (CORS_ORIGINS)
    'allowed_origins' => array_values(array_filter(array_merge([env('FRONTEND_URL', 'http://localhost:4200')], explode(',', (string) env('CORS_ORIGINS', ''))))),
    // i siti pubblicati (sottodomini) inviano moduli ed eventi alle API pubbliche
    'allowed_origins_patterns' => ['#^https://[a-z0-9-]+\\.'.preg_quote(env('SITES_BASE_DOMAIN', 'insegna.site'), '#').'$#'],
    'allowed_headers' => ['Content-Type', 'Authorization', 'X-Business-Id', 'Accept', 'X-Requested-With', 'X-Request-Id'],
    'exposed_headers' => ['X-Request-Id', 'Content-Disposition'],
    'max_age' => 3600,
    'supports_credentials' => false,
];
