<?php

namespace App\Services\Access;

use App\Exceptions\ApiException;
use App\Models\Role;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use App\Support\Access\AccessLevel;
use App\Support\Access\AdminSections;
use Illuminate\Support\Facades\DB;

/**
 * Voci della sidebar del backoffice abilitate per l'utente.
 *  - admin: tutte, sempre;
 *  - editor (e ruoli personalizzati): tutte, tranne quelle disattivate dall'admin per il ruolo
 *    (role_section_access) o per il singolo utente (user_section_access, che prevale sul ruolo);
 *    in piu' la voce richiede almeno uno dei permessi collegati del ruolo (matrice Ruoli e permessi).
 *  - user / customer: nessuna.
 */
class SectionAccessService
{
    public function __construct(private AuditLogger $audit) {}

    public function allowed(User $u): array
    {
        if (! $u->isPlatformAdmin()) {
            return [];
        }
        if ($u->isAdminLevel()) {
            return AdminSections::keys();
        }
        $roleIds = $u->roles->where('scope', 'platform')->whereNotIn('name', AccessLevel::NON_STAFF_ROLES)->pluck('id');
        $roleRows = DB::table('role_section_access')->whereIn('role_id', $roleIds)->get(['role_id', 'section_key', 'enabled']);
        $userRows = DB::table('user_section_access')->where('user_id', $u->id)->pluck('enabled', 'section_key');
        $perms = $u->platformPermissions();

        return array_values(array_filter(AdminSections::grantableKeys(), function ($key) use ($roleIds, $roleRows, $userRows, $perms) {
            if (isset($userRows[$key])) {
                $enabled = (bool) $userRows[$key];
            } else {
                // abilitata se almeno uno dei ruoli staff dell'utente non la disattiva
                $enabled = $roleIds->contains(fn ($rid) => ! $roleRows->first(fn ($r) => $r->role_id == $rid && $r->section_key === $key && ! $r->enabled));
            }
            return $enabled && array_intersect(AdminSections::permissions($key), $perms);
        }));
    }

    public function can(User $u, string ...$any): bool
    {
        if ($u->isAdminLevel()) {
            return true;
        }
        return (bool) array_intersect($any, $this->allowed($u));
    }

    /** Chiavi impostazioni modificabili da chi ha solo la voce "Edit home" (non "Impostazioni"). */
    public const EDIT_HOME_PREFIXES = ['brand.', 'company.', 'footer.', 'navbar.', 'site.', 'social.', 'topbar.', 'home.'];

    public function assertSettingKeys(User $u, array $keys): void
    {
        if ($this->can($u, 'impostazioni')) {
            return;
        }
        foreach ($keys as $k) {
            if (! \Illuminate\Support\Str::startsWith((string) $k, self::EDIT_HOME_PREFIXES)) {
                throw new \Illuminate\Auth\Access\AuthorizationException('Sezione "Impostazioni" non abilitata: chiave '.$k);
            }
        }
    }

    // ---------------- pannello admin "Accessi editor"

    /** Ruoli staff limitabili (tutti i ruoli di piattaforma tranne admin/super_admin/user/customer). */
    private function staffRoles()
    {
        return Role::where('scope', 'platform')->whereNotIn('name', array_merge(AccessLevel::ADMIN_ROLES, AccessLevel::NON_STAFF_ROLES))
            ->with('permissions:id,name')->orderByRaw("name = 'editor' DESC")->orderBy('id')->get();
    }

    public function overview(): array
    {
        $roles = $this->staffRoles();
        $roleRows = DB::table('role_section_access')->whereIn('role_id', $roles->pluck('id'))->get()->groupBy('role_id');
        $users = User::with('roles')->whereHas('roles', fn ($q) => $q->whereIn('roles.id', $roles->pluck('id')))
            ->whereDoesntHave('roles', fn ($q) => $q->whereIn('name', AccessLevel::ADMIN_ROLES))
            ->orderBy('first_name')->orderBy('last_name')->get();
        $userRows = DB::table('user_section_access')->whereIn('user_id', $users->pluck('id'))->get()->groupBy('user_id');

        return [
            'sections' => array_values(array_filter(AdminSections::describe(), fn ($s) => empty($s['admin_only']))),
            'roles' => $roles->map(function (Role $r) use ($roleRows) {
                $rows = collect($roleRows[$r->id] ?? [])->pluck('enabled', 'section_key');
                $perms = $r->permissions->pluck('name')->all();
                return [
                    'id' => $r->id, 'name' => $r->name, 'label' => $r->label,
                    'users_count' => DB::table('user_roles')->where('role_id', $r->id)->count(),
                    'sections' => collect(AdminSections::grantableKeys())->mapWithKeys(fn ($k) => [$k => isset($rows[$k]) ? (bool) $rows[$k] : true])->all(),
                    'blocked_by_permissions' => array_values(array_filter(AdminSections::grantableKeys(), fn ($k) => ! array_intersect(AdminSections::permissions($k), $perms))),
                ];
            })->values()->all(),
            'users' => $users->map(function (User $u) use ($userRows) {
                $role = $u->roles->where('scope', 'platform')->whereNotIn('name', AccessLevel::NON_STAFF_ROLES)->first();
                return [
                    'id' => $u->id, 'name' => $u->full_name, 'email' => $u->email, 'status' => $u->status,
                    'role' => $role?->name, 'role_label' => $role?->label,
                    'overrides' => collect($userRows[$u->id] ?? [])->filter(fn ($r) => ! AdminSections::isAdminOnly($r->section_key))->mapWithKeys(fn ($r) => [$r->section_key => (bool) $r->enabled])->all(),
                    'effective' => $this->allowed($u),
                ];
            })->values()->all(),
        ];
    }

    /** $sections: [key => bool] (true = abilitata per il ruolo). */
    public function updateRole(int $roleId, array $sections, User $by): array
    {
        $role = Role::findOrFail($roleId);
        if ($role->scope !== 'platform' || in_array($role->name, array_merge(AccessLevel::ADMIN_ROLES, AccessLevel::NON_STAFF_ROLES), true)) {
            throw ApiException::conflict('ROLE_NOT_RESTRICTABLE', 'Questo ruolo non ha voci di backoffice limitabili');
        }
        $old = DB::table('role_section_access')->where('role_id', $role->id)->pluck('enabled', 'section_key')->all();
        DB::transaction(function () use ($role, $sections, $by) {
            foreach ($sections as $key => $enabled) {
                if (! AdminSections::exists($key) || AdminSections::isAdminOnly($key)) {
                    continue;
                }
                DB::table('role_section_access')->updateOrInsert(
                    ['role_id' => $role->id, 'section_key' => $key],
                    ['enabled' => (bool) $enabled, 'updated_by' => $by->id, 'updated_at' => now(), 'created_at' => now()],
                );
            }
        });
        $this->audit->log('admin.editor_access.role_updated', $role, ['sections' => $old], ['sections' => $sections]);
        return $this->overview();
    }

    /** $overrides: [key => true|false|null] (null = eredita dal ruolo). */
    public function updateUser(int $userId, array $overrides, User $by): array
    {
        $u = User::with('roles')->findOrFail($userId);
        if ($u->isAdminLevel() || ! $u->isPlatformAdmin()) {
            throw ApiException::conflict('USER_NOT_RESTRICTABLE', 'Si possono limitare solo gli utenti editor del backoffice');
        }
        $old = DB::table('user_section_access')->where('user_id', $u->id)->pluck('enabled', 'section_key')->all();
        DB::transaction(function () use ($u, $overrides, $by) {
            foreach ($overrides as $key => $enabled) {
                if (! AdminSections::exists($key) || AdminSections::isAdminOnly($key)) {
                    continue;
                }
                if ($enabled === null) {
                    DB::table('user_section_access')->where('user_id', $u->id)->where('section_key', $key)->delete();
                } else {
                    DB::table('user_section_access')->updateOrInsert(
                        ['user_id' => $u->id, 'section_key' => $key],
                        ['enabled' => (bool) $enabled, 'updated_by' => $by->id, 'updated_at' => now(), 'created_at' => now()],
                    );
                }
            }
        });
        $this->audit->log('admin.editor_access.user_updated', $u, ['overrides' => $old], ['overrides' => $overrides]);
        return $this->overview();
    }
}
