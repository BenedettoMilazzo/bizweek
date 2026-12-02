<?php

namespace App\Support\Security;

use App\Services\Settings\SettingsService;
use Illuminate\Validation\Rules\Password;

/** Regola password unica (registrazione, reset, cambio) con lunghezza minima da Impostazioni > Sicurezza. */
final class PasswordPolicy
{
    public static function rule(): Password
    {
        return Password::min(max(8, app(SettingsService::class)->int('security.password_min_length')))->mixedCase()->numbers();
    }
}
