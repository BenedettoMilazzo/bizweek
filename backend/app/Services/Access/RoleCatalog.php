<?php

namespace App\Services\Access;

use Illuminate\Support\Facades\DB;

/**
 * Catalogo dei ruoli/permessi dei 4 livelli di accesso (admin, editor, user, customer).
 * Usato dalla migrazione (aggiornamento di database esistenti) e dal ConfigurationSeeder.
 * Solo operazioni additive/idempotenti: nessun ruolo, utente o permesso esistente viene eliminato.
 */
class RoleCatalog
{
    public const PLATFORM_ROLES = [
        'admin' => ['Amministratore', 'Gestisce ogni voce della sidebar del backoffice'],
        'editor' => ['Editor', 'Backoffice: tutte le voci, salvo quelle limitate dall\'admin'],
        'user' => ['Utente (attivita\')', 'Titolare di attivita\': area riservata con i dati della propria attivita\''],
        'customer' => ['Cliente', 'Segue le schede, ordini, messaggi e statistiche personali'],
    ];

    /** Nuovi permessi dell'area attivita' (scope business). */
    public const NEW_BUSINESS_PERMISSIONS = [
        'business.messages.manage' => ['engagement', 'Gestire i messaggi ricevuti'],
        'business.orders.manage' => ['engagement', 'Gestire gli ordini ricevuti'],
        'business.bookings.manage' => ['engagement', 'Gestire le prenotazioni'],
        'business.coupons.manage' => ['engagement', 'Gestire coupon e promozioni'],
        'business.updates.publish' => ['engagement', 'Pubblicare aggiornamenti per i follower'],
    ];

    /** Permessi nuovi concessi anche al collaboratore (business_editor). */
    public const BUSINESS_EDITOR_EXTRA = ['business.messages.manage', 'business.orders.manage', 'business.bookings.manage'];

    /** L'editor di piattaforma non gestisce mai ruoli e permessi, ne' gli account della piattaforma. */
    public const EDITOR_EXCLUDED = ['admin.roles.manage', 'admin.users.manage'];

    /**
     * Applica il catalogo. Restituisce un riepilogo (utile per la migrazione e per i log).
     * $mapUsers: assegna un livello agli account che non hanno ancora un ruolo di piattaforma.
     */
    public static function apply(bool $mapUsers = true): array
    {
        $now = now();
        $summary = ['roles_created' => [], 'super_admin_to_admin' => 0, 'mapped_user' => 0, 'mapped_customer' => 0];

        foreach (self::NEW_BUSINESS_PERMISSIONS as $name => [$group, $label]) {
            if (! DB::table('permissions')->where('name', $name)->exists()) {
                DB::table('permissions')->insert(['name' => $name, 'scope' => 'business', 'group_name' => $group, 'label' => $label, 'created_at' => $now, 'updated_at' => $now]);
            }
        }

        foreach (self::PLATFORM_ROLES as $name => [$label, $description]) {
            $role = DB::table('roles')->where('name', $name)->first();
            if (! $role) {
                DB::table('roles')->insert(['name' => $name, 'scope' => 'platform', 'label' => $label, 'description' => $description, 'is_system' => 1, 'created_at' => $now, 'updated_at' => $now]);
                $summary['roles_created'][] = $name;
            } else {
                // il ruolo esisteva (es. creato a mano dal pannello): lo rendiamo di sistema senza toccarne nome e utenti
                DB::table('roles')->where('id', $role->id)->update(['scope' => 'platform', 'is_system' => 1, 'description' => $role->description ?: $description, 'updated_at' => $now]);
            }
        }

        $roles = DB::table('roles')->pluck('id', 'name');
        $platformPerms = DB::table('permissions')->where('scope', 'platform')->pluck('id', 'name');

        // admin: tutti i permessi di piattaforma (equivalente al legacy super_admin)
        foreach (['admin', 'super_admin'] as $r) {
            if (isset($roles[$r])) {
                self::grant($roles[$r], $platformPerms->values()->all());
            }
        }
        // editor: tutti i permessi tranne ruoli/permessi, solo se il ruolo e' stato appena creato
        if (in_array('editor', $summary['roles_created'], true)) {
            self::grant($roles['editor'], $platformPerms->except(self::EDITOR_EXCLUDED)->values()->all());
        }
        // ruoli attivita': nuovi permessi
        $bizNew = DB::table('permissions')->whereIn('name', array_keys(self::NEW_BUSINESS_PERMISSIONS))->pluck('id', 'name');
        if (isset($roles['business_owner'])) {
            self::grant($roles['business_owner'], $bizNew->values()->all());
        }
        if (isset($roles['business_editor'])) {
            self::grant($roles['business_editor'], $bizNew->only(self::BUSINESS_EDITOR_EXTRA)->values()->all());
        }

        if ($mapUsers) {
            $summary = array_merge($summary, self::mapUsers($roles->all()));
        }

        return $summary;
    }

    /**
     * Mappatura degli account esistenti (additiva: aggiunge righe a user_roles, non ne rimuove).
     *  - super_admin            -> anche "admin"
     *  - admin, ruoli personalizzati -> invariati (admin = accesso completo, personalizzati = editor)
     *  - nessun ruolo + membro di almeno un'attivita' -> "user"
     *  - nessun ruolo e nessuna attivita'              -> "customer"
     */
    public static function mapUsers(array $roles): array
    {
        $now = now();
        $out = ['super_admin_to_admin' => 0, 'mapped_user' => 0, 'mapped_customer' => 0];
        if (isset($roles['super_admin'], $roles['admin'])) {
            $ids = DB::table('user_roles')->where('role_id', $roles['super_admin'])
                ->whereNotIn('user_id', DB::table('user_roles')->where('role_id', $roles['admin'])->select('user_id'))->pluck('user_id');
            foreach ($ids as $uid) {
                DB::table('user_roles')->insert(['user_id' => $uid, 'role_id' => $roles['admin'], 'created_at' => $now]);
            }
            $out['super_admin_to_admin'] = $ids->count();
        }
        $withoutRole = DB::table('users')->whereNotIn('id', DB::table('user_roles')->select('user_id'))->pluck('id');
        if ($withoutRole->isEmpty()) {
            return $out;
        }
        $members = DB::table('business_users')->whereIn('user_id', $withoutRole)->distinct()->pluck('user_id')->flip();
        foreach ($withoutRole as $uid) {
            $level = isset($members[$uid]) ? 'user' : 'customer';
            DB::table('user_roles')->insert(['user_id' => $uid, 'role_id' => $roles[$level], 'created_at' => $now]);
            $out[$level === 'user' ? 'mapped_user' : 'mapped_customer']++;
        }
        return $out;
    }

    private static function grant(int $roleId, array $permissionIds): void
    {
        $have = DB::table('role_permission')->where('role_id', $roleId)->pluck('permission_id')->flip();
        $rows = [];
        foreach ($permissionIds as $pid) {
            if (! isset($have[$pid])) {
                $rows[] = ['role_id' => $roleId, 'permission_id' => $pid];
            }
        }
        if ($rows) {
            DB::table('role_permission')->insert($rows);
        }
    }
}
