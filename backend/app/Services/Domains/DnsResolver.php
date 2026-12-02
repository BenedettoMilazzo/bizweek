<?php

namespace App\Services\Domains;

/** Astrazione sulla risoluzione DNS (in test si usa FakeDnsResolver, configurabile con DNS_RESOLVER=fake). */
interface DnsResolver
{
    /** @return string[] valori dei record TXT */
    public function txt(string $host): array;

    /** @return string[] target dei record CNAME */
    public function cname(string $host): array;
}
