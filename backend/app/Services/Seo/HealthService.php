<?php

namespace App\Services\Seo;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Controlli di salute per il monitoraggio (uptime check, load balancer). */
class HealthService
{
    public function check(): array
    {
        $checks = [];
        $t = microtime(true);
        try { DB::select('SELECT 1'); $checks['database'] = ['ok' => true, 'ms' => round((microtime(true) - $t) * 1000, 1)]; } catch (\Throwable $e) { $checks['database'] = ['ok' => false, 'error' => 'non raggiungibile']; }
        try { Cache::put('health:ping', 1, 10); $checks['cache'] = ['ok' => Cache::get('health:ping') === 1]; } catch (\Throwable) { $checks['cache'] = ['ok' => false]; }
        try { Storage::disk('public')->put('.health', (string) time()); $checks['storage'] = ['ok' => true]; } catch (\Throwable) { $checks['storage'] = ['ok' => false]; }
        try { $checks['queue'] = ['ok' => true, 'failed_jobs' => DB::table('failed_jobs')->count(), 'pending_jobs' => DB::table('jobs')->count()]; } catch (\Throwable) { $checks['queue'] = ['ok' => false]; }
        $checks['payments'] = ['ok' => true, 'configured' => app(\App\Services\Billing\Gateways\PaymentGateway::class)->isConfigured()];
        $ok = collect($checks)->every(fn ($c) => $c['ok']);
        return ['status' => $ok ? 'ok' : 'degraded', 'time' => now()->toIso8601String(), 'version' => config('app.version', '1.0.0'), 'checks' => $checks];
    }
}
