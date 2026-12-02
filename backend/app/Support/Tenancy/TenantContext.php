<?php

namespace App\Support\Tenancy;

use App\Models\Business;
use App\Models\BusinessUser;
use App\Models\User;

/**
 * Attivita' corrente della richiesta (risolta da ResolveTenant tramite header X-Business-Id).
 * Contiene anche i permessi effettivi del membro: ruolo + extra_permissions {grant, deny}.
 */
class TenantContext
{
    private ?Business $business = null;
    private ?BusinessUser $membership = null;
    private array $permissions = [];
    private bool $platformAdmin = false;

    public function set(Business $business, ?BusinessUser $membership, array $permissions, bool $platformAdmin = false): void
    {
        $this->business = $business;
        $this->membership = $membership;
        $this->permissions = $permissions;
        $this->platformAdmin = $platformAdmin;
    }

    public function clear(): void
    {
        $this->business = null;
        $this->membership = null;
        $this->permissions = [];
        $this->platformAdmin = false;
    }

    public function has(): bool
    {
        return $this->business !== null;
    }

    public function business(): Business
    {
        if (! $this->business) {
            throw new \App\Exceptions\ApiException('TENANT_REQUIRED', 'Header X-Business-Id mancante', 400);
        }
        return $this->business;
    }

    public function id(): ?int
    {
        return $this->business?->id;
    }

    public function membership(): ?BusinessUser
    {
        return $this->membership;
    }

    public function role(): ?string
    {
        return $this->platformAdmin && ! $this->membership ? 'platform_admin' : $this->membership?->role?->name;
    }

    public function permissions(): array
    {
        return $this->permissions;
    }

    public function can(string $permission): bool
    {
        return $this->platformAdmin || in_array($permission, $this->permissions, true);
    }

    public static function effectivePermissions(BusinessUser $m): array
    {
        $base = $m->role?->permissions->pluck('name')->all() ?? [];
        $extra = $m->extra_permissions ?? [];
        $base = array_unique(array_merge($base, $extra['grant'] ?? []));
        return array_values(array_diff($base, $extra['deny'] ?? []));
    }

    public static function forUser(User $user, Business $business): ?array
    {
        $m = BusinessUser::with('role.permissions')->where('business_id', $business->id)->where('user_id', $user->id)->first();
        return $m ? [$m, self::effectivePermissions($m)] : null;
    }
}
