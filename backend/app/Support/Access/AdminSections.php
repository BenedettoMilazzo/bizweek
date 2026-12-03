<?php

namespace App\Support\Access;

/**
 * Voci della sidebar del backoffice (chiavi identiche a quelle del frontend, admin-shell).
 * Ogni voce e' una "sezione": l'admin puo' abilitarla/disabilitarla per il ruolo editor
 * (e per i singoli editor). Il controllo e' applicato sia alla sidebar sia alle API
 * (middleware "section"). Le sezioni marcate admin_only non sono mai delegabili.
 */
final class AdminSections
{
    /** key => [label, gruppo, permessi di piattaforma collegati (basta uno)] */
    public const ALL = [
        'dashboard' => ['Dashboard', 'Generale', ['admin.dashboard.view']],
        'statistiche' => ['Statistiche', 'Contenuti', ['admin.dashboard.view']],
        'analytics' => ['Analytics', 'Contenuti', ['admin.dashboard.view', 'admin.audit.view']],
        'categorie' => ['Categorie', 'Contenuti', ['admin.catalog.manage']],
        'attivita' => ["Attivita'", 'Contenuti', ['admin.businesses.manage']],
        'piani' => ['Piani', 'Contenuti', ['admin.plans.manage', 'admin.billing.manage']],
        'abbonamenti' => ['Abbonamenti', 'Contenuti', ['admin.billing.manage']],
        'cms-pages' => ['Pagine CMS', 'Contenuti', ['admin.content.manage']],
        'promotions' => ['Promozioni', 'Contenuti', ['admin.billing.manage']],
        'banners' => ['Banner', 'Contenuti', ['admin.content.manage']],
        'recensioni' => ['Recensioni', 'Contenuti', ['admin.moderation.manage']],
        'ticket' => ['Ticket', 'Contenuti', ['admin.moderation.manage']],
        'siti' => ['Siti web', 'Contenuti', ['admin.moderation.manage']],
        'utenti' => ['Utenti', 'Sistema', ['admin.users.manage']],
        'edit-home' => ['Edit home', 'Sistema', ['admin.settings.manage']],
        'impostazioni' => ['Impostazioni', 'Sistema', ['admin.settings.manage', 'admin.roles.manage']],
        'audit' => ['Registro audit', 'Sistema', ['admin.audit.view']],
    ];

    /** Sezioni mai delegabili agli editor: solo il livello admin (e super_admin) vi accede. */
    public const ADMIN_ONLY = ['accessi-editor', 'utenti', 'impostazioni'];

    /** Risorse CRUD generiche del backoffice => sezione. */
    public const RESOURCE_SECTION = [
        'categories' => 'categorie', 'attributes' => 'categorie', 'tags' => 'categorie',
        'cms-pages' => 'cms-pages', 'templates' => 'cms-pages', 'redirects' => 'cms-pages', 'featured-placements' => 'cms-pages',
        'banners' => 'banners', 'promotions' => 'promotions',
    ];

    public static function keys(): array
    {
        return array_keys(self::ALL);
    }

    public static function isAdminOnly(string $key): bool
    {
        return in_array($key, self::ADMIN_ONLY, true);
    }

    /** Voci che l'admin puo' abilitare/disabilitare per gli editor. */
    public static function grantableKeys(): array
    {
        return array_values(array_filter(self::keys(), fn ($k) => ! self::isAdminOnly($k)));
    }

    public static function exists(string $key): bool
    {
        return isset(self::ALL[$key]);
    }

    public static function permissions(string $key): array
    {
        return self::ALL[$key][2] ?? [];
    }

    public static function describe(): array
    {
        return array_map(fn ($k) => ['key' => $k, 'label' => self::ALL[$k][0], 'group' => self::ALL[$k][1], 'permissions' => self::ALL[$k][2], 'admin_only' => self::isAdminOnly($k)], self::keys());
    }
}
