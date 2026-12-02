<?php

namespace App\Http\Middleware;

use App\Services\Settings\SettingsService;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;

/**
 * Modalita' manutenzione da Impostazioni > Generale: le richieste di scrittura rispondono 503,
 * tranne accesso/uscita, webhook di pagamento e operazioni degli amministratori di piattaforma.
 */
class MaintenanceGate
{
    private const ALLOWED = ['api/v1/auth/login', 'api/v1/auth/two-factor', 'api/v1/auth/logout', 'api/v1/webhooks/*', 'api/v1/admin/*'];

    public function __construct(private SettingsService $settings) {}

    public function handle(Request $request, Closure $next)
    {
        if (! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true) && $this->settings->bool('site.maintenance_mode')
            && ! $request->is(...self::ALLOWED) && ! $request->user('sanctum')?->isPlatformAdmin()) {
            return ApiResponse::error('MAINTENANCE', (string) $this->settings->get('site.maintenance_message'), 503);
        }
        return $next($request);
    }
}
