<?php

namespace Database\Seeders;

use App\Models\Attribute;
use App\Models\Category;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Setting;
use App\Models\SubscriptionPlan;
use App\Support\SqlFile;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Configurazione di base della piattaforma (NON dati fittizi): ruoli, piani, matrice funzionalita',
 * prezzi, permessi, categorie, attributi, impostazioni. Tutto modificabile dal backoffice. Idempotente.
 */
class ConfigurationSeeder extends Seeder
{
    public const BUSINESS_PERMISSIONS = [
        'business.profile.update' => ['profile', 'Modificare la scheda'],
        'business.contacts.update' => ['profile', 'Modificare contatti e orari'],
        'business.locations.manage' => ['profile', 'Gestire le sedi'],
        'business.media.manage' => ['media', 'Gestire foto e video'],
        'business.catalog.manage' => ['catalog', 'Gestire servizi e prodotti'],
        'business.reviews.reply' => ['reviews', 'Rispondere alle recensioni'],
        'business.stats.view' => ['stats', 'Vedere le statistiche'],
        'business.website.edit' => ['website', 'Modificare il sito'],
        'business.website.publish' => ['website', 'Pubblicare il sito'],
        'business.domains.manage' => ['website', 'Gestire i domini'],
        'business.publication.manage' => ['profile', 'Pubblicare o ritirare la scheda'],
        'business.billing.manage' => ['billing', 'Gestire abbonamento e fatturazione'],
        'business.members.manage' => ['team', 'Gestire gli utenti collegati'],
        'business.messages.manage' => ['engagement', 'Gestire i messaggi ricevuti'],
        'business.orders.manage' => ['engagement', 'Gestire gli ordini ricevuti'],
        'business.bookings.manage' => ['engagement', 'Gestire le prenotazioni'],
        'business.coupons.manage' => ['engagement', 'Gestire coupon e promozioni'],
        'business.updates.publish' => ['engagement', 'Pubblicare aggiornamenti per i follower'],
    ];

    public const EDITOR_PERMISSIONS = [
        'business.profile.update', 'business.contacts.update', 'business.locations.manage', 'business.media.manage',
        'business.catalog.manage', 'business.reviews.reply', 'business.stats.view', 'business.website.edit',
        'business.messages.manage', 'business.orders.manage', 'business.bookings.manage',
    ];

    public const PLATFORM_PERMISSIONS = [
        'admin.dashboard.view' => 'Dashboard', 'admin.businesses.manage' => 'Gestire attivita\'', 'admin.moderation.manage' => 'Moderazione',
        'admin.catalog.manage' => 'Categorie, attributi, tag', 'admin.users.manage' => 'Utenti', 'admin.billing.manage' => 'Abbonamenti e pagamenti',
        'admin.plans.manage' => 'Piani e funzionalita\'', 'admin.content.manage' => 'CMS, banner, template', 'admin.settings.manage' => 'Impostazioni',
        'admin.roles.manage' => 'Ruoli e permessi', 'admin.audit.view' => 'Log di audit',
    ];

    public function run(): void
    {
        if (! Role::exists()) {
            SqlFile::run(database_path('schema/insegna_config.sql'));
        }
        $this->permissions();
        $this->plans();
        $this->settings();
        $this->attributes();
        $this->categories();
    }

    private function permissions(): void
    {
        foreach (self::BUSINESS_PERMISSIONS as $name => [$group, $label]) {
            Permission::updateOrCreate(['name' => $name], ['scope' => 'business', 'group_name' => $group, 'label' => $label]);
        }
        foreach (self::PLATFORM_PERMISSIONS as $name => $label) {
            Permission::updateOrCreate(['name' => $name], ['scope' => 'platform', 'group_name' => 'admin', 'label' => $label]);
        }
        $roles = Role::pluck('id', 'name');
        $perm = Permission::pluck('id', 'name');
        $sync = [
            'business_owner' => array_keys(self::BUSINESS_PERMISSIONS),
            'business_editor' => self::EDITOR_PERMISSIONS,
            'super_admin' => array_keys(self::PLATFORM_PERMISSIONS),
            // livello "admin": gestisce ogni voce della sidebar (tutti i permessi, come il legacy super_admin)
            'admin' => array_keys(self::PLATFORM_PERMISSIONS),
        ];
        foreach ($sync as $role => $names) {
            Role::find($roles[$role])->permissions()->sync(array_map(fn ($n) => $perm[$n], $names));
        }
        // ruoli editor / user / customer (creati se mancanti; i permessi dell'editor si impostano solo alla creazione)
        \App\Services\Access\RoleCatalog::apply(false);
    }

    private function plans(): void
    {
        $meta = [
            'FREE' => ['Per iniziare: presenza essenziale nel portale.', null, [0, 0]],
            'BUSINESS' => ['Scheda completa, piu\' foto, video e statistiche di base.', null, [1490, 14900]],
            'PREMIUM' => ['Sito web con il Website Builder e dominio personalizzato.', 'Il piu\' scelto', [2990, 29900]],
            'PRO' => ['Massima visibilita\', strumenti promozionali e limiti estesi.', null, [5990, 59900]],
        ];
        foreach ($meta as $code => [$desc, $hl, [$month, $year]]) {
            $plan = SubscriptionPlan::where('code', $code)->first();
            $plan->update(['description' => $desc, 'highlight_label' => $hl, 'trial_days' => $code === 'PREMIUM' ? 14 : 0]);
            if ($month > 0 && ! $plan->prices()->exists()) {
                $plan->prices()->create(['billing_interval' => 'month', 'amount_cents' => $month, 'currency' => 'EUR', 'gateway' => 'stripe', 'gateway_price_id' => env('STRIPE_PRICE_'.$code.'_MONTH')]);
                $plan->prices()->create(['billing_interval' => 'year', 'amount_cents' => $year, 'currency' => 'EUR', 'gateway' => 'stripe', 'gateway_price_id' => env('STRIPE_PRICE_'.$code.'_YEAR')]);
            }
        }
    }

    /**
     * Impostazioni: i valori predefiniti vivono in SettingsRegistry (nessuna riga necessaria).
     * Qui si allinea solo il gruppo delle righe gia' presenti, senza mai toccarne il valore.
     */
    private function settings(): void
    {
        foreach (\App\Services\Settings\SettingsRegistry::fields() as $key => $f) {
            Setting::where('key', $key)->where('group_name', '!=', $f['group'])->update(['group_name' => $f['group']]);
        }
    }

    private function attributes(): void
    {
        $list = [
            ['wifi', 'Wi-Fi gratuito', 'wifi'], ['parking', 'Parcheggio', 'parking-circle'], ['accessible', 'Accessibile in sedia a rotelle', 'accessibility'],
            ['pets_allowed', 'Animali ammessi', 'dog'], ['card_payments', 'Pagamento con carta', 'credit-card'], ['delivery', 'Consegna a domicilio', 'truck'],
            ['outdoor_seating', 'Posti all\'aperto', 'trees'], ['air_conditioning', 'Aria condizionata', 'air-vent'], ['booking', 'Prenotazione online', 'calendar-check'],
        ];
        foreach ($list as $i => [$code, $label, $icon]) {
            Attribute::updateOrCreate(['code' => $code], ['label' => $label, 'type' => 'boolean', 'icon' => $icon, 'is_filterable' => 1, 'sort_order' => $i]);
        }
    }

    private function categories(): void
    {
        $tree = [
            ['Ristorazione', 'utensils', ['Ristoranti', 'Pizzerie', 'Trattorie e osterie', 'Sushi e cucina etnica', 'Pasticcerie', 'Gelaterie', 'Rosticcerie e street food']],
            ['Bar e locali', 'wine', ['Bar e caffetterie', 'Lounge bar e cocktail bar', 'Pub e birrerie', 'Enoteche e wine bar']],
            ['Ospitalita\'', 'bed-double', ['Hotel', 'Bed & Breakfast', 'Case vacanza', 'Agriturismi']],
            ['Bellezza e benessere', 'sparkles', ['Centri estetici', 'Parrucchieri', 'Barbieri', 'Centri benessere e spa', 'Palestre']],
            ['Salute', 'stethoscope', ['Studi medici', 'Dentisti', 'Fisioterapisti', 'Farmacie', 'Veterinari']],
            ['Professionisti', 'briefcase', ['Avvocati', 'Commercialisti', 'Architetti', 'Ingegneri', 'Notai', 'Consulenti']],
            ['Casa ed edilizia', 'hammer', ['Imprese edili', 'Idraulici', 'Elettricisti', 'Serramenti e infissi', 'Giardinaggio']],
            ['Immobiliare', 'home', ['Agenzie immobiliari', 'Amministratori di condominio']],
            ['Auto e moto', 'car', ['Officine', 'Carrozzerie', 'Gommisti', 'Concessionarie', 'Autonoleggi']],
            ['Negozi', 'shopping-bag', ['Abbigliamento', 'Alimentari', 'Elettronica', 'Arredamento', 'Fiori e piante', 'Librerie']],
            ['Servizi alla persona', 'heart-handshake', ['Lavanderie', 'Sartorie', 'Assistenza anziani', 'Babysitter e asili']],
            ['Eventi e tempo libero', 'party-popper', ['Organizzazione eventi', 'Fotografi', 'Scuole di ballo', 'Sale ricevimenti']],
        ];
        foreach ($tree as $i => [$name, $icon, $children]) {
            $parent = Category::withTrashed()->firstOrCreate(['slug' => Str::slug($name)], ['name' => $name, 'path' => '', 'depth' => 0, 'icon' => $icon, 'sort_order' => $i, 'seo_title' => Str::limit($name.' in Italia | Insegna', 70, ''), 'description' => 'Attivita\' della categoria '.$name]);
            if ($parent->path === '') { $parent->update(['path' => (string) $parent->id]); }
            foreach ($children as $j => $child) {
                $c = Category::withTrashed()->firstOrCreate(['slug' => Str::slug($child)], ['parent_id' => $parent->id, 'name' => $child, 'path' => '', 'depth' => 1, 'icon' => $icon, 'sort_order' => $j]);
                if ($c->path === '') { $c->update(['path' => $parent->path.'/'.$c->id]); }
            }
        }
        DB::table('category_attributes')->insertOrIgnore(
            Category::where('depth', 1)->pluck('id')->crossJoin(Attribute::pluck('id'))->map(fn ($p) => ['category_id' => $p[0], 'attribute_id' => $p[1]])->all()
        );
    }
}
