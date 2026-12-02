<?php

return [
    // dominio dei siti pubblicati dal Website Builder: {slug}.insegna.site
    'sites_base_domain' => env('SITES_BASE_DOMAIN', 'insegna.site'),
    // host del portale/API (le richieste per altri host vengono trattate come siti pubblicati)
    'portal_hosts' => array_filter(explode(',', env('PORTAL_HOSTS', 'localhost,127.0.0.1,api.insegna.it,insegna.it,www.insegna.it'))),
    'preview_token_ttl' => (int) env('PREVIEW_TOKEN_TTL', 1800),
    'max_upload_kb' => (int) env('MAX_UPLOAD_KB', 8192),
    'payment_gateway' => env('PAYMENT_GATEWAY', 'stripe'),
    'grace_days' => (int) env('BILLING_GRACE_DAYS', 7),
    'dns_resolver' => env('DNS_RESOLVER', 'system'), // system | fake (solo test)
    'caddy_target' => env('CADDY_TARGET', 'sites.insegna.site'),
    // dati dell'emittente delle fatture (da configurare in produzione)
    'issuer' => [
        'name' => env('ISSUER_NAME', 'Insegna S.r.l. (configurare ISSUER_NAME)'),
        'address' => env('ISSUER_ADDRESS', 'Indirizzo da configurare'),
        'vat_number' => env('ISSUER_VAT', '00000000000'),
    ],
];
