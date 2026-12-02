<?php

namespace App\Services\Domains;

/** Resolver in memoria usato nei test automatici: nessuna query DNS reale. */
class FakeDnsResolver implements DnsResolver
{
    public static array $txt = [];
    public static array $cname = [];

    public function txt(string $host): array { return self::$txt[strtolower($host)] ?? []; }
    public function cname(string $host): array { return self::$cname[strtolower($host)] ?? []; }
}
