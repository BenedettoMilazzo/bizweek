<?php

namespace App\Services\Domains;

class SystemDnsResolver implements DnsResolver
{
    public function txt(string $host): array
    {
        $r = @dns_get_record($host, DNS_TXT) ?: [];
        return array_values(array_filter(array_map(fn ($x) => $x['txt'] ?? implode('', $x['entries'] ?? []), $r)));
    }

    public function cname(string $host): array
    {
        $r = @dns_get_record($host, DNS_CNAME) ?: [];
        return array_values(array_filter(array_map(fn ($x) => rtrim(strtolower($x['target'] ?? ''), '.'), $r)));
    }
}
