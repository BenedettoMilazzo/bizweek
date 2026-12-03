<?php

namespace App\Services\Access;

use App\Models\Role;
use App\Models\User;
use App\Support\Access\AccessLevel;

/** Assegnazione dei livelli "user" e "customer" agli account del portale (mai sui ruoli di backoffice). */
class AccountLevelService
{
    /** Registrazione: "customer" (cliente) oppure "user" (ha un'attivita'). */
    public function assign(User $u, string $level): void
    {
        if (! in_array($level, [AccessLevel::USER, AccessLevel::CUSTOMER], true) || $u->isPlatformAdmin()) {
            return;
        }
        $ids = Role::whereIn('name', AccessLevel::NON_STAFF_ROLES)->pluck('id', 'name');
        if (! isset($ids[$level])) {
            return;
        }
        $u->roles()->detach($ids->except($level)->values()->all());
        $u->roles()->syncWithoutDetaching([$ids[$level] => ['created_at' => now()]]);
        $u->unsetRelation('roles');
    }

    /** Un cliente che registra un'attivita' o accetta un invito diventa "user". */
    public function promoteToUser(User $u): void
    {
        $u->loadMissing('roles');
        if ($u->isPlatformAdmin() || $u->hasPlatformRole('user')) {
            return;
        }
        $this->assign($u, AccessLevel::USER);
    }
}
