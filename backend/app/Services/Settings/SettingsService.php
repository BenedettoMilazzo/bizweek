<?php

namespace App\Services\Settings;

use App\Exceptions\ApiException;
use App\Models\Setting;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Impostazioni di piattaforma (tabella settings) descritte da SettingsRegistry.
 * - i segreti sono cifrati con APP_KEY e non vengono mai restituiti in chiaro;
 * - i valori salvati sovrascrivono a runtime la configurazione di .env (mail, Stripe, emittente, ...);
 * - le voci "public" sono esposte al portale da GET /public/settings.
 */
class SettingsService
{
    private const CACHE_KEY = 'settings:v2';

    /** @var array<string,mixed>|null valori grezzi (segreti ancora cifrati) */
    private ?array $raw = null;

    public function __construct(private AuditLogger $audit) {}

    /** Valori salvati (chiave => valore grezzo). */
    private function stored(): array
    {
        if ($this->raw === null) {
            $this->raw = Cache::rememberForever(self::CACHE_KEY, fn () => Setting::query()->pluck('value', 'key')->all());
        }
        return $this->raw;
    }

    public function flush(): void
    {
        $this->raw = null;
        Cache::forget(self::CACHE_KEY);
    }

    /** Valore salvato (null se mai salvato), segreti decifrati. */
    public function storedValue(string $key): mixed
    {
        $v = $this->stored()[$key] ?? null;
        if ($v !== null && SettingsRegistry::isSecret($key)) {
            try { return Crypt::decryptString((string) $v); } catch (\Throwable) { return null; }
        }
        return $v;
    }

    /** Valore effettivo: salvato oppure predefinito del catalogo. */
    public function get(string $key, mixed $default = null): mixed
    {
        $v = $this->storedValue($key);
        if ($v === null || $v === '') {
            return SettingsRegistry::fields()[$key]['default'] ?? $default;
        }
        return $v;
    }

    public function bool(string $key): bool
    {
        return filter_var($this->get($key), FILTER_VALIDATE_BOOLEAN);
    }

    public function int(string $key): int
    {
        return (int) $this->get($key);
    }

    /** Catalogo + valori per il pannello admin (segreti mascherati). */
    public function forAdmin(): array
    {
        $groups = [];
        foreach (SettingsRegistry::groups() as $g => $grp) {
            $fields = [];
            foreach ($grp['fields'] as $k => $f) {
                $secret = $f['type'] === 'secret';
                $value = $secret ? null : $this->get($k);
                $fields[] = array_filter([
                    'key' => $k, 'type' => $f['type'], 'label' => $f['label'], 'help' => $f['help'] ?? null,
                    'options' => isset($f['options']) ? collect($f['options'])->map(fn ($l, $v) => ['value' => (string) $v, 'label' => $l])->values()->all() : null,
                    'public' => (bool) ($f['public'] ?? false),
                    'required' => in_array('required', is_string($f['rules']) ? explode('|', $f['rules']) : $f['rules'], true),
                ], fn ($v) => $v !== null) + [
                    'value' => $value,
                    'url' => $f['type'] === 'image' && $value ? Storage::disk('public')->url($value) : null,
                    'is_set' => $secret ? $this->storedValue($k) !== null && $this->storedValue($k) !== '' : null,
                ];
            }
            $groups[] = ['key' => $g, 'label' => $grp['label'], 'icon' => $grp['icon'], 'help' => $grp['help'] ?? null, 'test' => $grp['test'] ?? null, 'fields' => $fields];
        }
        $envFile = app(EnvFileService::class);

        return [
            'groups' => $groups,
            'environment' => [ // valori infrastrutturali da .env (DB modificabile dal pannello)
                'app_url' => config('app.url'), 'frontend_url' => config('app.frontend_url'),
                'sites_base_domain' => config('insegna.sites_base_domain'), 'portal_hosts' => implode(', ', config('insegna.portal_hosts')),
                'queue' => config('queue.default'), 'cache' => config('cache.default'), 'app_env' => config('app.env'),
                'database' => $envFile->databaseConfig(),
            ],
        ];
    }

    /**
     * Aggiorna un insieme di impostazioni. $values: chiave => valore. $clear: segreti da cancellare.
     * I segreti vuoti/null non modificano il valore esistente.
     */
    public function update(array $values, array $clear, User $by): array
    {
        $fields = SettingsRegistry::fields();
        $unknown = array_values(array_diff(array_merge(array_keys($values), $clear), array_keys($fields)));
        if ($unknown) {
            throw new ApiException('VALIDATION_ERROR', 'Impostazione sconosciuta', 422, ['fields' => collect($unknown)->mapWithKeys(fn ($k) => [$k => ['Chiave non prevista']])->all()]);
        }
        foreach ($values as $k => $v) {
            $t = $fields[$k]['type'];
            if ($t === 'list') {
                $values[$k] = collect(is_array($v) ? $v : preg_split('/\r?\n|,/', (string) $v))->map(fn ($x) => trim((string) $x))->filter()->unique()->values()->all();
            } elseif ($t === 'bool') {
                $values[$k] = filter_var($v, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ?? $v;
            } elseif (in_array($t, ['int'], true) && is_numeric($v)) {
                $values[$k] = (int) $v;
            } elseif ($t === 'number' && is_numeric($v)) {
                $values[$k] = (float) $v;
            } elseif (is_string($v)) {
                if (str_starts_with($k, 'stripe.') || str_starts_with($k, 'paypal.') || str_starts_with($k, 'nexi.')) {
                    $values[$k] = $this->sanitizePaymentCredential($k, $v);
                } else {
                    $values[$k] = trim($v) === '' ? null : trim($v);
                }
            }
            if ($t === 'secret' && ($values[$k] === null || $values[$k] === '')) {
                unset($values[$k]); // segreto non modificato
            }
        }
        // validazione sull'insieme effettivo (valori attuali + nuovi), regole solo sulle chiavi modificate
        $data = [];
        foreach ($fields as $k => $f) {
            data_set($data, $k, array_key_exists($k, $values) ? $values[$k] : ($f['type'] === 'secret' ? null : $this->get($k)));
        }
        $rules = [];
        $check = array_keys($values);
        foreach ($fields as $k => $f) { // regole condizionate (required_if...) sempre verificate sull'insieme
            if ($f['type'] !== 'secret' && str_contains(json_encode($f['rules']), 'required_if')) { $check[] = $k; }
        }
        foreach (array_unique($check) as $k) {
            $rules[$k] = $fields[$k]['rules'];
            if (isset($fields[$k]['item_rules'])) { $rules[$k.'.*'] = $fields[$k]['item_rules']; }
        }
        $v = Validator::make($data, $rules, [], collect($fields)->map(fn ($f) => $f['label'])->all());
        if ($v->fails()) {
            throw new ValidationException($v);
        }
        foreach ($values as $k => $val) {
            $stored = $fields[$k]['type'] === 'secret' ? Crypt::encryptString((string) $val) : $val;
            Setting::updateOrCreate(['key' => $k], ['group_name' => $fields[$k]['group'], 'value' => $stored, 'is_secret' => $fields[$k]['type'] === 'secret', 'updated_by' => $by->id]);
        }
        foreach ($clear as $k) {
            if (SettingsRegistry::isSecret($k)) {
                Setting::where('key', $k)->update(['value' => null, 'updated_by' => $by->id]);
            }
        }
        $this->flush();
        $this->applyToConfig();
        // nel registro solo le chiavi (mai i valori: possono contenere segreti)
        $this->audit->log('admin.settings.updated', null, [], ['keys' => array_values(array_merge(array_keys($values), $clear))]);
        return $this->forAdmin();
    }

    /** Carica un'immagine per un campo di tipo image (logo, favicon, ...). */
    public function upload(string $key, \Illuminate\Http\UploadedFile $file, User $by): array
    {
        $f = SettingsRegistry::fields()[$key] ?? null;
        if (! $f || $f['type'] !== 'image') {
            throw new ApiException('VALIDATION_ERROR', 'Il campo non accetta immagini', 422, ['fields' => ['key' => ['Campo non valido']]]);
        }
        $old = $this->storedValue($key);
        $path = $file->storePublicly('settings', 'public');
        Setting::updateOrCreate(['key' => $key], ['group_name' => $f['group'], 'value' => $path, 'is_secret' => false, 'updated_by' => $by->id]);
        if ($old && $old !== $path && str_starts_with((string) $old, 'settings/')) {
            Storage::disk('public')->delete($old); // sostituito: il file precedente non e' piu' referenziato
        }
        $this->flush();
        $this->audit->log('admin.settings.updated', null, [], ['keys' => [$key]]);
        return ['key' => $key, 'value' => $path, 'url' => Storage::disk('public')->url($path)];
    }

    /** Impostazioni esposte al portale (mai segreti). */
    public function publicSettings(): array
    {
        $out = [];
        foreach (SettingsRegistry::fields() as $k => $f) {
            if (! ($f['public'] ?? false) || $f['type'] === 'secret') { continue; }
            $val = $this->get($k);
            $out[$k] = $f['type'] === 'image' ? ($val ? Storage::disk('public')->url($val) : null) : $val;
        }
        // derivati utili al frontend
        $out['payments.enabled'] = app(\App\Services\Billing\Gateways\PaymentGateway::class)->isConfigured();
        $out['recaptcha.enabled'] = $this->bool('recaptcha.enabled') && $this->get('recaptcha.site_key') && $this->storedValue('recaptcha.secret_key');
        $out['openai.enabled'] = $this->bool('openai.enabled') && (bool) $this->storedValue('openai.api_key');
        $out['google.maps_provider'] = $this->get('google.maps_provider') === 'google' && $this->get('google.maps_api_key') ? 'google' : 'osm';
        $provider = (string) $this->get('newsletter.provider', 'none');
        $configured = match ($provider) {
            'mailchimp' => (bool) $this->storedValue('mailchimp.api_key') && (bool) $this->get('mailchimp.list_id'),
            'getresponse' => (bool) $this->storedValue('getresponse.api_key') && (bool) $this->get('getresponse.campaign_id'),
            default => false,
        };
        $out['newsletter.available'] = $this->bool('newsletter.public_enabled') && $configured;
        return $out;
    }

    /** Applica i valori salvati alla configurazione runtime (chiamato al boot e dopo ogni salvataggio). */
    public function applyToConfig(): void
    {
        try {
            if (! Schema::hasTable('settings')) { return; }
            $s = fn (string $k) => $this->storedValue($k);
            if ($s('site.name')) { config(['app.name' => $s('site.name')]); }
            // email
            $mailer = $s('mail.mailer');
            if ($s('mail.host') || in_array($mailer, ['log', 'sendmail'], true)) {
                config(['mail.default' => $mailer ?: 'smtp']);
                if ($s('mail.host')) {
                    config([
                        'mail.mailers.smtp.host' => $s('mail.host'), 'mail.mailers.smtp.port' => (int) ($s('mail.port') ?: 587),
                        'mail.mailers.smtp.username' => $s('mail.username'), 'mail.mailers.smtp.password' => $s('mail.password'),
                        'mail.mailers.smtp.encryption' => ($s('mail.encryption') ?: 'tls') === 'none' ? null : ($s('mail.encryption') ?: 'tls'),
                    ]);
                }
            }
            if ($s('mail.from_address')) { config(['mail.from.address' => $s('mail.from_address')]); }
            if ($s('mail.from_name')) { config(['mail.from.name' => $s('mail.from_name')]); }
            // Stripe
            foreach (['stripe.publishable_key' => 'services.stripe.key', 'stripe.secret_key' => 'services.stripe.secret', 'stripe.webhook_secret' => 'services.stripe.webhook_secret', 'stripe.tax_rate_id' => 'services.stripe.tax_rate_id'] as $k => $c) {
                if ($s($k)) { config([$c => $s($k)]); }
            }
            if ($s('billing.grace_days') !== null) { config(['insegna.grace_days' => (int) $s('billing.grace_days')]); }
            if ($s('uploads.max_kb') !== null) { config(['insegna.max_upload_kb' => (int) $s('uploads.max_kb')]); }
            if ($s('domains.cname_target')) { config(['insegna.caddy_target' => $s('domains.cname_target')]); }
            if ($s('security.token_ttl_days') !== null) { // minuti; 0 = token senza scadenza
                config(['sanctum.expiration' => (int) $s('security.token_ttl_days') > 0 ? (int) $s('security.token_ttl_days') * 1440 : null]);
            }
            // emittente delle ricevute
            if ($s('company.legal_name')) {
                $addr = trim(implode(' ', array_filter([$s('company.address'), $s('company.postal_code'), $s('company.city'), $s('company.province') ? '('.strtoupper($s('company.province')).')' : null])));
                config(['insegna.issuer' => [
                    'name' => $s('company.legal_name'), 'address' => $addr ?: config('insegna.issuer.address'), 'vat_number' => $s('company.vat_number') ?: config('insegna.issuer.vat_number'),
                    'tax_code' => $s('company.tax_code'), 'pec' => $s('company.pec'), 'sdi_code' => $s('company.sdi_code'), 'rea' => $s('company.rea'), 'share_capital' => $s('company.share_capital'),
                ]]);
            }
        } catch (\Throwable $e) {
            // database non ancora migrato o non raggiungibile: resta la configurazione di .env
            logger()->debug('Impostazioni non applicate: '.$e->getMessage());
        }
    }

    /**
     * Normalizza chiavi gateway incollate da Dashboard / .env
     * (spazi, zero-width, virgolette, eventuale KEY=value).
     */
    private function sanitizePaymentCredential(string $key, string $value): ?string
    {
        $clean = trim($value);
        $clean = preg_replace('/[\x{200B}-\x{200D}\x{FEFF}]+/u', '', $clean) ?? $clean;
        // Riga .env intera: STRIPE_SECRET="sk_test_..."
        if (str_contains($clean, '=') && preg_match('/^[A-Z0-9_.]+=\s*(.+)$/i', $clean, $m)) {
            $clean = trim($m[1]);
        }
        $clean = trim($clean);
        // Virgolette / backtick ai bordi (anche tipografiche).
        $clean = preg_replace('/^[\s"\'`“”‘’]+|[\s"\'`“”‘’]+$/u', '', $clean) ?? $clean;
        $clean = preg_replace('/\s+/u', '', $clean) ?? $clean;
        if ($clean === '') {
            return null;
        }
        // Prefissi Stripe: accetta anche maiuscolo accidentale.
        if (str_starts_with($key, 'stripe.')) {
            if (preg_match('/^(pk|sk|rk|whsec|txr)_/i', $clean)) {
                $parts = explode('_', $clean, 3);
                if (count($parts) >= 2) {
                    $parts[0] = strtolower($parts[0]);
                    if (isset($parts[1]) && in_array(strtolower($parts[1]), ['test', 'live'], true)) {
                        $parts[1] = strtolower($parts[1]);
                    }
                    $clean = implode('_', $parts);
                } else {
                    $clean = strtolower(substr($clean, 0, 6)).substr($clean, 6);
                }
            }
        }

        return $clean;
    }
}
