<?php

namespace App\Http\Middleware;

use App\Services\Settings\IntegrationsService;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;

/** reCAPTCHA v3 (Impostazioni > Google API): token nell'header X-Recaptcha-Token. Inattivo se non configurato. */
class VerifyRecaptcha
{
    public function __construct(private IntegrationsService $integrations) {}

    public function handle(Request $request, Closure $next, string $action = 'submit')
    {
        if ($this->integrations->recaptchaActive()
            && ! $this->integrations->verifyRecaptcha($request->header('X-Recaptcha-Token') ?: $request->input('recaptcha_token'), $action, $request->ip())) {
            return ApiResponse::error('RECAPTCHA_FAILED', 'Verifica anti-spam non superata, riprova', 422);
        }
        return $next($request);
    }
}
