<?php

namespace App\Services\Admin;

use App\Exceptions\ApiException;
use App\Models\Permission;
use App\Models\Role;
use App\Services\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Ruoli e permessi (Impostazioni > Ruoli e permessi): ruoli di piattaforma personalizzati e matrice dei permessi. */
class RoleService
{
    public function __construct(private AuditLogger $audit) {}

    public function list(): array
    {
        $users = DB::table('user_roles')->selectRaw('role_id, COUNT(*) c')->groupBy('role_id')->pluck('c', 'role_id');
        $members = DB::table('business_users')->selectRaw('role_id, COUNT(*) c')->groupBy('role_id')->pluck('c', 'role_id');
        return Role::with('permissions:id,name')->orderBy('scope')->orderBy('id')->get()->map(fn (Role $r) => [
            'id' => $r->id, 'name' => $r->name, 'scope' => $r->scope, 'label' => $r->label, 'description' => $r->description, 'is_system' => $r->is_system,
            'locked' => in_array($r->name, \App\Support\Access\AccessLevel::ADMIN_ROLES, true),
            'staff' => $r->scope === 'platform' && ! in_array($r->name, \App\Support\Access\AccessLevel::NON_STAFF_ROLES, true),
            'users_count' => (int) ($users[$r->id] ?? 0) + (int) ($members[$r->id] ?? 0),
            'permissions' => $r->permissions->pluck('name')->values(),
        ])->all();
    }

    public function permissions(): array
    {
        return Permission::orderBy('scope')->orderBy('group_name')->orderBy('name')->get(['id', 'name', 'scope', 'group_name', 'label'])->toArray();
    }

    public function create(array $data): Role
    {
        $name = Str::slug($data['name'] ?? $data['label'], '_');
        if (Role::where('name', $name)->exists()) {
            throw new ApiException('VALIDATION_ERROR', 'Esiste gia\' un ruolo con questo codice', 422, ['fields' => ['name' => ['Codice gia\' in uso']]]);
        }
        return DB::transaction(function () use ($data, $name) {
            $role = Role::create(['name' => $name, 'scope' => 'platform', 'label' => $data['label'], 'description' => $data['description'] ?? null, 'is_system' => false]);
            $role->permissions()->sync(Permission::where('scope', 'platform')->whereIn('name', $data['permissions'] ?? [])->pluck('id'));
            $this->audit->log('admin.role.created', $role, [], ['permissions' => $data['permissions'] ?? []]);
            return $role;
        });
    }

    public function update(int $id, array $data): Role
    {
        $role = Role::findOrFail($id);
        if (in_array($role->name, \App\Support\Access\AccessLevel::ADMIN_ROLES, true) && isset($data['permissions'])) {
            throw ApiException::conflict('ROLE_LOCKED', 'L\'amministratore ha sempre tutti i permessi');
        }
        $old = $role->permissions()->pluck('name')->all();
        $role->update(array_intersect_key($data, array_flip(['label', 'description'])));
        if (isset($data['permissions'])) {
            $role->permissions()->sync(Permission::where('scope', $role->scope)->whereIn('name', $data['permissions'])->pluck('id'));
        }
        $this->audit->log('admin.role.updated', $role, ['permissions' => $old], array_intersect_key($data, array_flip(['label', 'description', 'permissions'])));
        return $role;
    }

    public function delete(int $id): void
    {
        $role = Role::findOrFail($id);
        if ($role->is_system) {
            throw ApiException::conflict('ROLE_SYSTEM', 'I ruoli di sistema non possono essere eliminati');
        }
        if (DB::table('user_roles')->where('role_id', $id)->exists()) {
            throw ApiException::conflict('ROLE_IN_USE', 'Il ruolo e\' assegnato ad almeno un utente: rimuovilo prima dagli utenti');
        }
        $this->audit->log('admin.role.deleted', $role);
        $role->delete();
    }
}
