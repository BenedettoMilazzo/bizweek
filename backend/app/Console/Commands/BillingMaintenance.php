<?php

namespace App\Console\Commands;

use App\Services\Billing\SubscriptionService;
use App\Services\Domains\DomainService;
use Illuminate\Console\Command;

class BillingMaintenance extends Command
{
    protected $signature = 'insegna:maintenance';

    protected $description = 'Scadenze abbonamenti, ricontrollo domini in attesa e conservazione dati GDPR';

    public function handle(SubscriptionService $subs, DomainService $domains, \App\Services\Settings\GdprService $gdpr): int
    {
        $out = $subs->maintenance();
        $out['domains_checked'] = $domains->recheckPending();
        $out += $gdpr->run(); // conservazione dati (Impostazioni > Privacy e cookie)
        foreach ($out as $k => $v) { $this->line("$k: $v"); }
        return self::SUCCESS;
    }
}
