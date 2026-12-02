<?php

namespace App\Http\Middleware;

use App\Services\Auth\TwoFactorService;
use App\Services\Settings\SettingsService;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;

/** Impostazioni > Sicurezza: 2FA obbligatoria per accedere al backoffice. */
class RequireAdminTwoFactor
{
    public function __construct(private SettingsService $settings, private TwoFactorService $twoFactor) {}

    public function handle(Request $request, Closure $next)
    {
        $u = $request->user();
        if ($u && $this->settings->bool('security.admin_2fa_required') && ! $this->twoFactor->enabled($u)) {
            return ApiResponse::error('TWO_FACTOR_REQUIRED', 'Attiva l\'autenticazione a due fattori (Account > Sicurezza) per usare il backoffice', 403);
        }
        return $next($request);
    }
}
