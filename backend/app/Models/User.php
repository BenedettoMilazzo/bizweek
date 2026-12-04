<?php

namespace App\Models;

use App\Support\Access\AccessLevel;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmail
{
    use HasApiTokens, Notifiable, SoftDeletes;

    protected $guarded = ['id', 'uuid'];

    protected $hidden = ['password', 'remember_token', 'last_login_ip', 'two_factor_secret', 'two_factor_recovery_codes'];

    protected $appends = ['avatar_url'];

    protected $casts = [
        'email_verified_at' => 'datetime',
        'last_login_at' => 'datetime',
        'terms_accepted_at' => 'datetime',
        'marketing_consent_at' => 'datetime',
        'two_factor_confirmed_at' => 'datetime',
        'password' => 'hashed',
    ];

    protected static function booted(): void
    {
        static::creating(fn (User $u) => $u->uuid ??= (string) Str::uuid());
    }

    public function roles()
    {
        return $this->belongsToMany(Role::class, 'user_roles')->withPivot('created_at');
    }

    public function memberships()
    {
        return $this->hasMany(BusinessUser::class);
    }

    public function businesses()
    {
        return $this->belongsToMany(Business::class, 'business_users')->withPivot('role_id', 'extra_permissions');
    }

    public function hasPlatformRole(string ...$names): bool
    {
        return $this->roles->whereIn('name', $names)->isNotEmpty();
    }

    /**
     * Livello di accesso: admin | editor | user | customer (vedi App\Support\Access\AccessLevel).
     * Account senza ruolo di piattaforma (legacy): "user" se membro di un'attivita', altrimenti "customer".
     */
    public function accessLevel(): string
    {
        $platform = $this->roles->where('scope', 'platform');
        if ($platform->whereIn('name', AccessLevel::ADMIN_ROLES)->isNotEmpty()) {
            return AccessLevel::ADMIN;
        }
        if ($platform->whereNotIn('name', AccessLevel::NON_STAFF_ROLES)->isNotEmpty()) {
            return AccessLevel::EDITOR;
        }
        if ($platform->where('name', 'user')->isNotEmpty()) {
            return AccessLevel::USER;
        }
        if ($platform->where('name', 'customer')->isNotEmpty()) {
            return AccessLevel::CUSTOMER;
        }
        return $this->memberships()->whereHas('business', fn ($b) => $b->whereNull('deleted_at'))->exists()
            ? AccessLevel::USER
            : AccessLevel::CUSTOMER;
    }

    public function isAdminLevel(): bool
    {
        return $this->roles->where('scope', 'platform')->whereIn('name', AccessLevel::ADMIN_ROLES)->isNotEmpty();
    }

    /** Staff del backoffice: admin, editor o ruoli personalizzati (NON user/customer). */
    public function isPlatformAdmin(): bool
    {
        return $this->roles->where('scope', 'platform')->whereNotIn('name', AccessLevel::NON_STAFF_ROLES)->isNotEmpty();
    }

    /** Permessi granulari del backoffice (Impostazioni > Ruoli e permessi). Il livello admin li ha tutti. */
    public function platformPermissions(): array
    {
        if ($this->isAdminLevel()) {
            return \App\Models\Permission::where('scope', 'platform')->pluck('name')->all();
        }
        $this->loadMissing('roles.permissions');
        return $this->roles->where('scope', 'platform')->whereNotIn('name', AccessLevel::NON_STAFF_ROLES)
            ->flatMap(fn ($r) => $r->permissions->pluck('name'))->unique()->values()->all();
    }

    public function hasPlatformPermission(string ...$any): bool
    {
        return $this->isAdminLevel() || ($this->isPlatformAdmin() && (bool) array_intersect($any, $this->platformPermissions()));
    }

    public function follows()
    {
        return $this->hasMany(BusinessFollow::class);
    }

    public function getFullNameAttribute(): string
    {
        return trim($this->first_name.' '.$this->last_name);
    }

    public function getAvatarUrlAttribute(): ?string
    {
        if (! $this->avatar_path) {
            return null;
        }

        return \Illuminate\Support\Facades\Storage::disk('public')->url($this->avatar_path);
    }
}
