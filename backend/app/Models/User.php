<?php

namespace App\Models;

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

    /** Qualsiasi ruolo di piattaforma (super_admin, admin o ruoli personalizzati creati dal backoffice). */
    public function isPlatformAdmin(): bool
    {
        return $this->roles->where('scope', 'platform')->isNotEmpty();
    }

    /** Permessi granulari del backoffice (Impostazioni > Ruoli e permessi). Il super admin li ha tutti. */
    public function platformPermissions(): array
    {
        if ($this->hasPlatformRole('super_admin')) {
            return \App\Models\Permission::where('scope', 'platform')->pluck('name')->all();
        }
        $this->loadMissing('roles.permissions');
        return $this->roles->where('scope', 'platform')->flatMap(fn ($r) => $r->permissions->pluck('name'))->unique()->values()->all();
    }

    public function hasPlatformPermission(string ...$any): bool
    {
        return $this->hasPlatformRole('super_admin') || (bool) array_intersect($any, $this->platformPermissions());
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
