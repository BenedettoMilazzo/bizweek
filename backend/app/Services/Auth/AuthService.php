<?php

namespace App\Services\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use App\Services\Settings\IntegrationsService;
use App\Services\Settings\SettingsService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class AuthService
{
    public function __construct(private AuditLogger $audit, private TwoFactorService $twoFactor, private SettingsService $settings, private IntegrationsService $integrations) {}

    public function register(array $data): array
    {
        if (! $this->settings->bool('site.registration_open')) {
            throw new ApiException('REGISTRATION_CLOSED', 'Le registrazioni sono momentaneamente chiuse', 403);
        }
        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'first_name' => $data['first_name'],
                'last_name' => $data['last_name'],
                'email' => Str::lower($data['email']),
                'password' => $data['password'],
                'phone' => $data['phone'] ?? null,
                'terms_accepted_at' => now(),
                'marketing_consent_at' => ! empty($data['marketing_consent']) ? now() : null,
            ]);
            // livello di accesso scelto in registrazione: cliente (default) oppure titolare di attivita'
            app(\App\Services\Access\AccountLevelService::class)->assign($user, ($data['account_type'] ?? 'customer') === 'user' ? 'user' : 'customer');
            event(new Registered($user)); // invia la mail di verifica (in sviluppo MAIL_MAILER=log)
            return $user;
        });
        $this->audit->log('auth.registered', $user);
        if ($user->marketing_consent_at) { // consenso marketing: iscrizione alla newsletter configurata (mai bloccante)
            try { $this->integrations->subscribe($user); } catch (\Throwable $e) { logger()->warning('Iscrizione newsletter non riuscita: '.$e->getMessage()); }
        }
        return ['user' => $user, 'token' => $user->createToken($data['device_name'] ?? 'web')->plainTextToken];
    }

    public function login(string $email, string $password, string $device, ?string $ip): array
    {
        $user = User::where('email', Str::lower($email))->first();
        if (! $user || ! Hash::check($password, $user->password)) {
            throw new ApiException('INVALID_CREDENTIALS', 'Email o password non corretti', 401);
        }
        if ($user->status === 'suspended') {
            throw new ApiException('ACCOUNT_SUSPENDED', 'Account sospeso', 403);
        }
        if ($this->twoFactor->enabled($user)) { // secondo fattore: nessun token finche' il codice non e' verificato
            return ['user' => $user, 'two_factor_challenge' => $this->twoFactor->challenge($user)];
        }
        return $this->issue($user, $device, $ip);
    }

    public function issue(User $user, string $device, ?string $ip): array
    {
        $user->forceFill(['last_login_at' => now(), 'last_login_ip' => $ip ? @inet_pton($ip) ?: null : null])->save();
        return ['user' => $user, 'token' => $user->createToken($device)->plainTextToken];
    }

    public function completeTwoFactor(string $challenge, ?string $code, ?string $recovery, string $device, ?string $ip): array
    {
        $user = $this->twoFactor->userFromChallenge($challenge);
        if (! $this->twoFactor->check($user, $code, $recovery)) {
            throw new ApiException('VALIDATION_ERROR', 'Codice non valido', 422, ['fields' => ['code' => ['Codice non valido o scaduto']]]);
        }
        return $this->issue($user, $device, $ip);
    }

    public function sendResetLink(string $email): void
    {
        // risposta sempre uguale: non riveliamo se l'email esiste
        Password::sendResetLink(['email' => Str::lower($email)]);
    }

    public function resetPassword(array $data): void
    {
        $status = Password::reset($data, function (User $user, string $password) {
            $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
            $user->tokens()->delete();
            event(new PasswordReset($user));
        });
        if ($status !== Password::PASSWORD_RESET) {
            throw new ApiException('INVALID_RESET_TOKEN', 'Link di reset non valido o scaduto', 422);
        }
    }

    public function changePassword(User $user, string $current, string $new): void
    {
        if (! Hash::check($current, $user->password)) {
            throw new ApiException('VALIDATION_ERROR', 'Password attuale non corretta', 422, ['fields' => ['current_password' => ['Password attuale non corretta']]]);
        }
        $user->forceFill(['password' => $new])->save();
        $user->tokens()->where('id', '!=', $user->currentAccessToken()?->id)->delete();
        $this->audit->log('account.password_changed', $user);
    }

    public function verifyEmail(int $id, string $hash): User
    {
        $user = User::findOrFail($id);
        if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            throw new ApiException('INVALID_VERIFICATION_LINK', 'Link di verifica non valido', 403);
        }
        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
        }
        return $user;
    }

    public function deleteAccount(User $user, string $password): void
    {
        if (! Hash::check($password, $user->password)) {
            throw new ApiException('VALIDATION_ERROR', 'Password non corretta', 422);
        }
        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            $this->audit->log('account.deleted', $user);
            $user->delete(); // soft delete: i dati restano per obblighi contabili
        });
    }

    public function profile(User $user): array
    {
        $user->loadMissing('roles');
        $memberships = $user->memberships()->with(['business:id,uuid,name,slug,status', 'role:id,name,label'])->get();
        return [
            'id' => $user->id,
            'uuid' => $user->uuid,
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'email' => $user->email,
            'phone' => $user->phone,
            'locale' => $user->locale,
            'email_verified' => $user->hasVerifiedEmail(),
            'platform_roles' => $user->roles->pluck('name'),
            'access_level' => $user->accessLevel(),
            'admin_sections' => app(\App\Services\Access\SectionAccessService::class)->allowed($user),
            'two_factor_enabled' => $this->twoFactor->enabled($user),
            'platform_permissions' => $user->isPlatformAdmin() ? $user->platformPermissions() : [],
            'businesses' => $memberships->filter(fn ($m) => $m->business)->map(fn ($m) => [
                'id' => $m->business->id,
                'uuid' => $m->business->uuid,
                'name' => $m->business->name,
                'slug' => $m->business->slug,
                'status' => $m->business->status,
                'role' => $m->role->name,
                'permissions' => \App\Support\Tenancy\TenantContext::effectivePermissions($m->load('role.permissions')),
            ])->values(),
        ];
    }
}
