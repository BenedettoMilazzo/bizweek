<?php

namespace App\Services\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use App\Support\Security\Totp;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/** Autenticazione a due fattori (TOTP) per qualsiasi account; obbligatoria per gli admin se attivata in Impostazioni. */
class TwoFactorService
{
    public function __construct(private AuditLogger $audit) {}

    public function enabled(User $u): bool
    {
        return $u->two_factor_confirmed_at !== null && $u->two_factor_secret;
    }

    public function status(User $u): array
    {
        return ['enabled' => $this->enabled($u), 'pending' => ! $this->enabled($u) && (bool) $u->two_factor_secret,
            'recovery_codes_left' => $this->enabled($u) ? count($this->recoveryCodes($u)) : 0];
    }

    /** Genera (o rigenera) un segreto non ancora confermato e restituisce QR SVG e chiave per l'inserimento manuale. */
    public function setup(User $u): array
    {
        if ($this->enabled($u)) {
            throw ApiException::conflict('TWO_FACTOR_ALREADY_ENABLED', 'L\'autenticazione a due fattori e\' gia\' attiva');
        }
        $secret = Totp::generateSecret();
        $u->forceFill(['two_factor_secret' => Crypt::encryptString($secret), 'two_factor_confirmed_at' => null, 'two_factor_recovery_codes' => null])->save();
        $uri = Totp::uri((string) config('app.name'), $u->email, $secret);
        $svg = (new Writer(new ImageRenderer(new RendererStyle(200, 1), new SvgImageBackEnd())))->writeString($uri);
        return ['secret' => $secret, 'otpauth_uri' => $uri, 'qr_svg' => $svg];
    }

    public function confirm(User $u, string $code): array
    {
        if (! $u->two_factor_secret || $this->enabled($u)) {
            throw new ApiException('TWO_FACTOR_NOT_PENDING', 'Avvia prima la configurazione', 409);
        }
        if (! Totp::verify(Crypt::decryptString($u->two_factor_secret), $code)) {
            throw new ApiException('VALIDATION_ERROR', 'Codice non valido', 422, ['fields' => ['code' => ['Codice non valido o scaduto']]]);
        }
        $codes = collect(range(1, 8))->map(fn () => Str::upper(Str::random(5).'-'.Str::random(5)))->all();
        $u->forceFill(['two_factor_confirmed_at' => now(), 'two_factor_recovery_codes' => Crypt::encryptString(json_encode(array_map(fn ($c) => Hash::make($c), $codes)))])->save();
        $this->audit->log('account.2fa_enabled', $u);
        return ['enabled' => true, 'recovery_codes' => $codes];
    }

    public function disable(User $u, string $password): void
    {
        if (! Hash::check($password, $u->password)) {
            throw new ApiException('VALIDATION_ERROR', 'Password non corretta', 422, ['fields' => ['password' => ['Password non corretta']]]);
        }
        $u->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        $this->audit->log('account.2fa_disabled', $u);
    }

    private function recoveryCodes(User $u): array
    {
        try { return json_decode(Crypt::decryptString((string) $u->two_factor_recovery_codes), true) ?: []; } catch (\Throwable) { return []; }
    }

    /** Verifica codice TOTP oppure codice di recupero (monouso). */
    public function check(User $u, ?string $code, ?string $recovery): bool
    {
        if ($code && Totp::verify(Crypt::decryptString($u->two_factor_secret), $code)) {
            return true;
        }
        if ($recovery) {
            $hashes = $this->recoveryCodes($u);
            foreach ($hashes as $i => $h) {
                if (Hash::check(strtoupper(trim($recovery)), $h)) {
                    unset($hashes[$i]);
                    $u->forceFill(['two_factor_recovery_codes' => Crypt::encryptString(json_encode(array_values($hashes)))])->save();
                    $this->audit->log('account.2fa_recovery_used', $u);
                    return true;
                }
            }
        }
        return false;
    }

    /** Token di sfida emesso dopo password corretta: valido 5 minuti, cifrato. */
    public function challenge(User $u): string
    {
        return Crypt::encryptString(json_encode(['uid' => $u->id, 'exp' => now()->addMinutes(5)->timestamp]));
    }

    public function userFromChallenge(string $challenge): User
    {
        try { $p = json_decode(Crypt::decryptString($challenge), true); } catch (\Throwable) { $p = null; }
        if (! $p || ($p['exp'] ?? 0) < time() || ! ($u = User::find($p['uid'] ?? 0))) {
            throw new ApiException('TWO_FACTOR_CHALLENGE_EXPIRED', 'Sessione di verifica scaduta: accedi di nuovo', 401);
        }
        return $u;
    }
}
