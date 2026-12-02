<?php

namespace App\Services\Settings;

use App\Models\SearchLog;
use App\Models\User;
use Illuminate\Support\Str;

/** Conservazione dei dati secondo Impostazioni > Privacy e cookie (eseguito da insegna:maintenance). */
class GdprService
{
    public function __construct(private SettingsService $settings) {}

    public function run(): array
    {
        $logs = SearchLog::where('created_at', '<', now()->subDays($this->settings->int('gdpr.search_logs_retention_days')))->delete();
        $anon = 0;
        User::onlyTrashed()->where('deleted_at', '<', now()->subDays($this->settings->int('gdpr.deleted_accounts_anonymize_days')))
            ->where('email', 'not like', 'deleted-%@anonimizzato.invalid')
            ->each(function (User $u) use (&$anon) {
                // i record contabili restano collegati all'id; i dati personali vengono sostituiti
                $u->forceFill([
                    'first_name' => 'Utente', 'last_name' => 'eliminato', 'email' => 'deleted-'.$u->uuid.'@anonimizzato.invalid',
                    'phone' => null, 'avatar_path' => null, 'password' => Str::random(40), 'last_login_ip' => null, 'remember_token' => null,
                    'two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null, 'marketing_consent_at' => null,
                ])->saveQuietly();
                $anon++;
            });
        return ['search_logs_pruned' => $logs, 'accounts_anonymized' => $anon];
    }
}
