<?php

namespace App\Services\Domains;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\Website;
use App\Models\WebsiteDomain;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\FeatureGate;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Domini personalizzati: verifica della proprieta' tramite record TXT _insegna-verify.{host}
 * (o CNAME verso il target Caddy). Il certificato TLS e' emesso da Caddy on-demand, che prima di
 * emetterlo interroga /api/v1/public/domains/ask?domain=... (risponde 200 solo per domini verificati).
 */
class DomainService
{
    public function __construct(private FeatureGate $gate, private DnsResolver $dns, private AuditLogger $audit) {}

    public function list(Website $site)
    {
        return WebsiteDomain::where('website_id', $site->id)->orderByDesc('is_primary')->get()->map(fn ($d) => $this->present($d));
    }

    public function present(WebsiteDomain $d): array
    {
        return $d->only(['id', 'hostname', 'is_primary', 'redirect_www', 'verification_method', 'status', 'failure_reason', 'last_checked_at', 'verified_at', 'ssl_status']) + [
            'instructions' => [
                'txt' => ['type' => 'TXT', 'name' => '_insegna-verify.'.$d->hostname, 'value' => 'insegna-verify='.$d->verification_token],
                'cname' => ['type' => 'CNAME', 'name' => $d->hostname, 'value' => config('insegna.caddy_target')],
            ],
        ];
    }

    public static function normalize(string $host): string
    {
        $host = strtolower(trim($host));
        $host = preg_replace('#^https?://#', '', $host);
        $host = rtrim(explode('/', $host)[0], '.');
        if (function_exists('idn_to_ascii') && preg_match('/[^\x20-\x7e]/', $host)) {
            $host = idn_to_ascii($host, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: $host;
        }
        return $host;
    }

    public function add(Business $b, Website $site, array $data): WebsiteDomain
    {
        if (! app(\App\Services\Settings\SettingsService::class)->bool('sites.custom_domains_enabled')) {
            throw new ApiException('CUSTOM_DOMAINS_DISABLED', 'I domini personalizzati sono momentaneamente disattivati', 403);
        }
        $this->gate->ensureEnabled($b, 'domain.custom');
        $host = self::normalize($data['hostname']);
        if (! preg_match('/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $host) || strlen($host) > 253) {
            throw new ApiException('VALIDATION_ERROR', 'Nome di dominio non valido', 422, ['fields' => ['hostname' => ['Nome di dominio non valido']]]);
        }
        $base = config('insegna.sites_base_domain');
        $portal = config('insegna.portal_hosts');
        if (str_ends_with($host, '.'.$base) || $host === $base || in_array($host, $portal, true) || str_ends_with($host, '.insegna.it')) {
            throw new ApiException('VALIDATION_ERROR', 'Questo dominio non puo\' essere collegato', 422, ['fields' => ['hostname' => ['Dominio riservato']]]);
        }
        $existing = WebsiteDomain::where('active_hostname', $host)->first();
        if ($existing) {
            $sameSite = (int) $existing->website_id === (int) $site->id;
            $ownerBusinessId = (int) ($existing->website()->withoutGlobalScopes()->value('business_id') ?? 0);
            $sameBusiness = $ownerBusinessId > 0 && $ownerBusinessId === (int) $b->id;
            // Stesso sito, oppure altro sito dello stesso business con dominio non ancora attivo:
            // riusa / sposta invece di DOMAIN_TAKEN (tipico dopo ricreazione sito).
            if ($sameSite || ($sameBusiness && in_array($existing->status, ['pending', 'failed'], true))) {
                $fromWebsiteId = (int) $existing->website_id;
                $existing->fill([
                    'website_id' => $site->id,
                    'redirect_www' => $data['redirect_www'] ?? $existing->redirect_www,
                    'failure_reason' => $existing->status === 'active' ? $existing->failure_reason : null,
                ]);
                if (in_array($existing->status, ['pending', 'failed'], true)) {
                    $existing->verification_token = $existing->verification_token ?: Str::random(40);
                    $existing->status = 'pending';
                    $existing->check_attempts = 0;
                    $existing->last_checked_at = null;
                    $existing->is_primary = $existing->is_primary || ! WebsiteDomain::where('website_id', $site->id)->where('id', '!=', $existing->id)->exists();
                }
                $existing->save();
                $this->audit->log($sameSite ? 'domain.reused' : 'domain.moved', $existing, [], ['hostname' => $host, 'from_website_id' => $fromWebsiteId], $b->id);
                return $existing->fresh();
            }
            throw ApiException::conflict('DOMAIN_TAKEN', 'Dominio gia\' collegato a un altro sito');
        }
        $d = WebsiteDomain::create([
            'website_id' => $site->id, 'hostname' => $host, 'redirect_www' => $data['redirect_www'] ?? true,
            'verification_method' => 'txt', 'verification_token' => Str::random(40), 'status' => 'pending',
            'is_primary' => ! WebsiteDomain::where('website_id', $site->id)->exists(),
        ]);
        $this->audit->log('domain.added', $d, [], ['hostname' => $host], $b->id);
        return $d;
    }

    public function verify(WebsiteDomain $d): WebsiteDomain
    {
        $expected = 'insegna-verify='.$d->verification_token;
        $txt = $this->dns->txt('_insegna-verify.'.$d->hostname);
        $cname = $this->dns->cname($d->hostname);
        $ok = in_array($expected, array_map('trim', $txt), true);
        $method = 'txt';
        if (! $ok && in_array(strtolower(config('insegna.caddy_target')), $cname, true)) {
            $ok = true;
            $method = 'cname';
        }
        $d->fill(['check_attempts' => $d->check_attempts + 1, 'last_checked_at' => now()]);
        if ($ok) {
            $d->fill(['status' => 'active', 'verification_method' => $method, 'verified_at' => $d->verified_at ?? now(), 'failure_reason' => null, 'ssl_status' => 'pending']);
        } else {
            $d->fill(['status' => $d->check_attempts >= 50 ? 'failed' : 'pending', 'failure_reason' => 'Record TXT o CNAME non trovato (la propagazione DNS puo\' richiedere alcune ore)']);
        }
        $d->save();
        return $d;
    }

    public function makePrimary(Website $site, WebsiteDomain $d): WebsiteDomain
    {
        if ($d->status !== 'active') {
            throw ApiException::conflict('DOMAIN_NOT_VERIFIED', 'Il dominio deve essere verificato prima di diventare principale');
        }
        DB::transaction(function () use ($site, $d) {
            WebsiteDomain::where('website_id', $site->id)->update(['is_primary' => 0]);
            WebsiteDomain::whereKey($d->id)->update(['is_primary' => 1]);
        });
        return $d->fresh();
    }

    public function remove(WebsiteDomain $d): void
    {
        $d->update(['status' => 'removed', 'is_primary' => 0]);
        $d->delete(); // soft delete: lo storico resta, l'hostname torna disponibile (active_hostname = NULL)
        $this->audit->log('domain.removed', $d, [], ['hostname' => $d->hostname], $d->website?->business_id);
    }

    /** Endpoint "ask" di Caddy on-demand TLS: true solo per domini attivi di siti pubblicati o sottodomini esistenti. */
    public function allowCertificate(string $host): bool
    {
        $host = self::normalize($host);
        $base = config('insegna.sites_base_domain');
        if (str_ends_with($host, '.'.$base)) {
            $slug = substr($host, 0, -strlen('.'.$base));
            return Website::withoutGlobalScopes()->where('slug', $slug)->where('status', 'published')->exists();
        }
        $bare = str_starts_with($host, 'www.') ? substr($host, 4) : $host;
        return WebsiteDomain::whereIn('active_hostname', [$host, $bare])->where('status', 'active')
            ->whereHas('website', fn ($q) => $q->withoutGlobalScopes()->where('status', 'published'))->exists();
    }

    /** Job periodico: ricontrolla i domini in attesa. */
    public function recheckPending(): int
    {
        $n = 0;
        WebsiteDomain::where('status', 'pending')->where(fn ($q) => $q->whereNull('last_checked_at')->orWhere('last_checked_at', '<', now()->subMinutes(10)))
            ->limit(200)->get()->each(function ($d) use (&$n) { $this->verify($d); $n++; });
        return $n;
    }
}
