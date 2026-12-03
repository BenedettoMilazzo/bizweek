<?php

namespace Tests\Feature;

use App\Models\BusinessProduct;
use App\Models\BusinessUser;
use App\Models\Role;
use App\Models\User;
use App\Services\Access\RoleCatalog;
use App\Support\Access\AdminSections;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Livelli di accesso admin / editor / user / customer: sidebar, API, limitazioni editor e scoping dei dati. */
class AccessLevelsTest extends TestCase
{
    private function product($b, string $name = 'TEST QA Prodotto', float $price = 10.0): BusinessProduct
    {
        return BusinessProduct::withoutGlobalScopes()->create(['business_id' => $b->id, 'name' => $name, 'slug' => \Illuminate\Support\Str::slug($name.'-'.uniqid()), 'price' => $price]);
    }

    private function customer(): User
    {
        return $this->makeUser([], 'customer');
    }

    public function test_access_level_and_sidebar_sections_per_role(): void
    {
        $admin = $this->makeUser([], 'admin');
        $legacy = $this->makeUser([], 'super_admin');
        $editor = $this->makeUser([], 'editor');
        $user = $this->makeUser([], 'user');
        $customer = $this->customer();

        $this->asUser($admin)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.access_level', 'admin')->assertJsonPath('data.admin_sections', AdminSections::keys());
        $this->asUser($legacy)->getJson('/api/v1/auth/me')->assertJsonPath('data.access_level', 'admin');
        $this->asUser($editor)->getJson('/api/v1/auth/me')->assertJsonPath('data.access_level', 'editor')->assertJsonPath('data.admin_sections', AdminSections::grantableKeys());
        $this->asUser($user)->getJson('/api/v1/auth/me')->assertJsonPath('data.access_level', 'user')->assertJsonPath('data.admin_sections', [])->assertJsonPath('data.platform_permissions', []);
        $this->asUser($customer)->getJson('/api/v1/auth/me')->assertJsonPath('data.access_level', 'customer')->assertJsonPath('data.admin_sections', []);

        // backoffice: admin ed editor si', user e customer no
        foreach ([$admin, $legacy, $editor] as $u) {
            $this->asUser($u)->getJson('/api/v1/admin/dashboard')->assertOk();
        }
        // Utenti e Impostazioni: solo livello admin (anche super_admin)
        foreach ([$admin, $legacy] as $u) {
            $this->asUser($u)->getJson('/api/v1/admin/users')->assertOk();
            $this->asUser($u)->getJson('/api/v1/admin/settings')->assertOk();
        }
        foreach ([$editor, $user, $customer] as $u) {
            $this->asUser($u)->getJson('/api/v1/admin/users')->assertStatus(403);
            $this->asUser($u)->postJson('/api/v1/admin/users', ['first_name' => 'TEST', 'last_name' => 'QA', 'email' => 'qa-block@insegna.test', 'password' => 'Password123!'])->assertStatus(403);
            $this->asUser($u)->putJson('/api/v1/admin/settings', ['values' => ['mail.host' => 'smtp.test-qa.invalid']])->assertStatus(403);
        }
        foreach ([$user, $customer] as $u) {
            $this->asUser($u)->getJson('/api/v1/admin/dashboard')->assertStatus(403);
        }
        // area cliente solo per customer
        $this->asUser($customer)->getJson('/api/v1/me/dashboard')->assertOk();
        foreach ([$admin, $editor, $user] as $u) {
            $this->asUser($u)->getJson('/api/v1/me/dashboard')->assertStatus(403);
        }
        // l'admin ha sempre tutti i permessi; ruoli e accessi editor riservati all'admin
        $this->asUser($admin)->getJson('/api/v1/admin/roles')->assertOk();
        $this->asUser($admin)->getJson('/api/v1/admin/editor-access')->assertOk()->assertJsonPath('data.roles.0.name', 'editor');
        $this->asUser($editor)->getJson('/api/v1/admin/roles')->assertStatus(403);
        $this->asUser($editor)->getJson('/api/v1/admin/editor-access')->assertStatus(403);
    }

    public function test_admin_restricts_editor_sections_globally_and_per_user(): void
    {
        $admin = $this->makeUser([], 'admin');
        $e1 = $this->makeUser([], 'editor');
        $e2 = $this->makeUser([], 'editor');
        $roleId = Role::where('name', 'editor')->value('id');

        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/roles/'.$roleId, ['sections' => ['abbonamenti' => false, 'banners' => false, 'attivita' => false]])->assertOk();
        $this->asUser($e1)->getJson('/api/v1/admin/subscriptions')->assertStatus(403);
        $this->asUser($e1)->getJson('/api/v1/admin/banners')->assertStatus(403); // CRUD generico
        $this->asUser($e1)->getJson('/api/v1/admin/cms-pages')->assertOk();
        $this->asUser($e1)->getJson('/api/v1/admin/businesses')->assertStatus(403);
        $me = $this->asUser($e1)->getJson('/api/v1/auth/me')->json('data.admin_sections');
        $this->assertNotContains('abbonamenti', $me);
        $this->assertNotContains('utenti', $me);
        $this->assertNotContains('impostazioni', $me);
        $this->assertContains('dashboard', $me);
        // senza la voce "Attivita'" l'editor non entra nemmeno nell'area di un'attivita' via X-Business-Id
        $b = $this->makeBusiness();
        $this->asMember($e1, $b)->getJson('/api/v1/business/dashboard')->assertStatus(404);
        $this->asMember($admin, $b)->getJson('/api/v1/business/dashboard')->assertOk();

        // eccezione per il singolo editor: e2 riabilitato su Abbonamenti; e1 bloccato anche su Dashboard
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/users/'.$e2->id, ['overrides' => ['abbonamenti' => true]])->assertOk();
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/users/'.$e1->id, ['overrides' => ['dashboard' => false, 'statistiche' => false]])->assertOk();
        $this->asUser($e2)->getJson('/api/v1/admin/subscriptions')->assertOk();
        $this->asUser($e2)->getJson('/api/v1/admin/businesses')->assertStatus(403);
        $this->asUser($e1)->getJson('/api/v1/admin/dashboard')->assertStatus(403);
        // null = torna a ereditare dal ruolo
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/users/'.$e2->id, ['overrides' => ['abbonamenti' => null]])->assertOk();
        $this->asUser($e2)->getJson('/api/v1/admin/subscriptions')->assertStatus(403);
        $this->assertDatabaseMissing('user_section_access', ['user_id' => $e2->id, 'section_key' => 'abbonamenti']);

        // validazioni e protezioni
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/roles/'.$roleId, ['sections' => ['inesistente' => false]])->assertStatus(422);
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/users/'.$admin->id, ['overrides' => ['banners' => false]])->assertStatus(409);
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/roles/'.Role::where('name', 'admin')->value('id'), ['sections' => ['banners' => false]])->assertStatus(409);
        $this->asUser($e2)->putJson('/api/v1/admin/editor-access/users/'.$e2->id, ['overrides' => ['banners' => true]])->assertStatus(403);
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/roles/'.$roleId, ['sections' => ['utenti' => true]])->assertStatus(422);
        $this->asUser($admin)->putJson('/api/v1/admin/editor-access/users/'.$e2->id, ['overrides' => ['impostazioni' => true]])->assertStatus(422);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.editor_access.role_updated']);
    }

    public function test_editor_cannot_take_over_admin_accounts_and_edit_home_scope(): void
    {
        $admin = $this->makeUser([], 'admin');
        $editor = $this->makeUser([], 'editor');
        $this->asUser($editor)->putJson('/api/v1/admin/users/'.$admin->id, ['email' => 'qa-presa@insegna.test'])->assertStatus(403);
        $this->asUser($editor)->putJson('/api/v1/admin/users/'.$admin->id, ['password' => 'NuovaPassword123!'])->assertStatus(403);
        $this->asUser($editor)->postJson('/api/v1/admin/users', ['first_name' => 'TEST', 'last_name' => 'QA', 'email' => 'qa-x@insegna.test', 'password' => 'Password123!', 'platform_roles' => ['admin']])->assertStatus(403);
        // solo "Edit home": puo' cambiare i testi della home ma non le impostazioni (es. SMTP)
        DB::table('role_section_access')->insert(['role_id' => Role::where('name', 'editor')->value('id'), 'section_key' => 'impostazioni', 'enabled' => 0]);
        $this->asUser($editor)->putJson('/api/v1/admin/settings', ['values' => ['site.tagline' => 'TEST QA tagline']])->assertOk();
        $this->asUser($editor)->putJson('/api/v1/admin/settings', ['values' => ['mail.host' => 'smtp.test-qa.invalid']])->assertStatus(403);
    }

    public function test_utenti_and_impostazioni_are_admin_only_and_not_grantable(): void
    {
        $admin = $this->makeUser([], 'admin');
        $legacy = $this->makeUser([], 'super_admin');
        $editor = $this->makeUser([], 'editor');
        $roleId = Role::where('name', 'editor')->value('id');

        $overview = $this->asUser($admin)->getJson('/api/v1/admin/editor-access')->assertOk()->json('data');
        $keys = array_column($overview['sections'], 'key');
        $this->assertNotContains('utenti', $keys);
        $this->assertNotContains('impostazioni', $keys);
        $this->assertNotContains('accessi-editor', $keys);
        $this->assertContains('edit-home', $keys);
        $this->assertArrayNotHasKey('utenti', $overview['roles'][0]['sections']);
        $this->assertArrayNotHasKey('impostazioni', $overview['roles'][0]['sections']);

        // nemmeno forzando la riga nel DB o il permesso si sblocca la sezione
        DB::table('role_section_access')->updateOrInsert(
            ['role_id' => $roleId, 'section_key' => 'utenti'],
            ['enabled' => 1, 'updated_at' => now(), 'created_at' => now()],
        );
        $permId = DB::table('permissions')->where('name', 'admin.users.manage')->value('id');
        DB::table('role_permission')->insertOrIgnore(['role_id' => $roleId, 'permission_id' => $permId]);
        $editor->unsetRelation('roles');
        $this->asUser($editor->fresh())->getJson('/api/v1/admin/users')->assertStatus(403);
        $this->asUser($editor)->postJson('/api/v1/admin/users', ['first_name' => 'TEST', 'last_name' => 'QA', 'email' => 'qa-force@insegna.test', 'password' => 'Password123!'])->assertStatus(403);
        $this->asUser($editor)->deleteJson('/api/v1/admin/users/'.$admin->id)->assertStatus(403);
        $me = $this->asUser($editor)->getJson('/api/v1/auth/me')->json('data.admin_sections');
        $this->assertNotContains('utenti', $me);
        $this->assertNotContains('impostazioni', $me);

        foreach ([$admin, $legacy] as $u) {
            $this->asUser($u)->getJson('/api/v1/admin/users')->assertOk();
            $this->asUser($u)->getJson('/api/v1/admin/settings')->assertOk();
        }
    }


    public function test_user_sees_only_own_business_data(): void
    {
        $ownerA = $this->makeUser([], 'user');
        $a = $this->publish($this->makeBusiness($ownerA));
        $ownerB = $this->makeUser([], 'user');
        $b = $this->publish($this->makeBusiness($ownerB));
        $customer = $this->customer();
        $pa = $this->product($a);
        $pb = $this->product($b);
        $orderA = $this->asUser($customer)->postJson('/api/v1/me/orders', ['business_id' => $a->id, 'items' => [['product_id' => $pa->id, 'quantity' => 1]]])->assertCreated()->json('data');
        $orderB = $this->asUser($customer)->postJson('/api/v1/me/orders', ['business_id' => $b->id, 'items' => [['product_id' => $pb->id, 'quantity' => 2]]])->assertCreated()->json('data');
        // prodotto di un'altra attivita': rifiutato
        $this->asUser($customer)->postJson('/api/v1/me/orders', ['business_id' => $a->id, 'items' => [['product_id' => $pb->id, 'quantity' => 1]]])->assertStatus(422);

        $this->asMember($ownerA, $a)->getJson('/api/v1/business/orders')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $orderA['id']);
        $this->asMember($ownerA, $a)->getJson('/api/v1/business/orders/'.$orderB['id'])->assertStatus(404);
        $this->asMember($ownerA, $a)->putJson('/api/v1/business/orders/'.$orderB['id'].'/status', ['status' => 'confirmed'])->assertStatus(404);
        $this->asMember($ownerA, $b)->getJson('/api/v1/business/orders')->assertStatus(404); // attivita' altrui
        $bk = $this->asMember($ownerB, $b)->postJson('/api/v1/business/bookings', ['customer_name' => 'TEST QA', 'starts_at' => now()->addDay()->toIso8601String(), 'party_size' => 2])->assertCreated()->json('data');
        $this->asMember($ownerA, $a)->putJson('/api/v1/business/bookings/'.$bk['id'], ['status' => 'cancelled'])->assertStatus(404);
        $this->asMember($ownerA, $a)->deleteJson('/api/v1/business/bookings/'.$bk['id'])->assertStatus(404);
        $cb = $this->asMember($ownerB, $b)->postJson('/api/v1/business/coupons', ['code' => 'TESTQA5', 'title' => 'TEST QA', 'discount_type' => 'percent', 'discount_value' => 5])->assertCreated()->json('data');
        $this->asMember($ownerA, $a)->deleteJson('/api/v1/business/coupons/'.$cb['id'])->assertStatus(404);
        $this->asMember($ownerA, $a)->getJson('/api/v1/business/coupons')->assertOk()->assertJsonCount(0, 'data');
        // il customer non ha accesso all'area attivita' e il user non ha accesso all'area cliente
        $this->asMember($customer, $a)->getJson('/api/v1/business/orders')->assertStatus(404);
        $this->asUser($ownerA)->getJson('/api/v1/me/orders')->assertStatus(403);
        // summary/analytics della propria attivita'
        $this->asMember($ownerA, $a)->getJson('/api/v1/business/engagement/summary')->assertOk()->assertJsonPath('data.orders_pending', 1);
        $this->asMember($ownerA, $a)->getJson('/api/v1/business/analytics?days=30')->assertOk()->assertJsonPath('data.orders.count', 1)->assertJsonPath('data.orders.revenue_cents', 1000);
        $this->asMember($ownerA, $a)->getJson('/api/v1/business/dashboard')->assertOk()->assertJsonPath('data.engagement.orders_pending', 1);
    }

    public function test_business_editor_member_permissions(): void
    {
        $owner = $this->makeUser([], 'user');
        $b = $this->makeBusiness($owner);
        $member = $this->makeUser([], 'user');
        BusinessUser::create(['business_id' => $b->id, 'user_id' => $member->id, 'role_id' => Role::where('name', 'business_editor')->value('id'), 'accepted_at' => now()]);
        $this->asMember($member, $b)->getJson('/api/v1/business/messages')->assertOk();
        $this->asMember($member, $b)->getJson('/api/v1/business/orders')->assertOk();
        $this->asMember($member, $b)->getJson('/api/v1/business/bookings')->assertOk();
        $this->asMember($member, $b)->getJson('/api/v1/business/coupons')->assertStatus(403);
        $this->asMember($member, $b)->postJson('/api/v1/business/updates', ['title' => 'TEST QA'])->assertStatus(403);
        $this->asMember($owner, $b)->getJson('/api/v1/business/coupons')->assertOk();
    }

    public function test_customer_follow_updates_coupons_orders_and_messages(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        $owner = $this->makeUser([], 'user');
        $b = $this->publish($this->makeBusiness($owner));
        $p1 = $this->product($b, 'TEST QA Arancino', 3.5);
        $customer = $this->customer();
        $other = $this->customer();

        // segue la scheda
        $this->asUser($customer)->postJson('/api/v1/me/follows', ['slug' => $b->slug])->assertCreated()->assertJsonPath('data.following', true)->assertJsonPath('data.followers_count', 1);
        $this->asUser($customer)->getJson('/api/v1/me/follows/status?slug='.$b->slug)->assertJsonPath('data.following', true);
        $this->asUser($customer)->getJson('/api/v1/me/follows')->assertOk()->assertJsonPath('data.0.business_id', $b->id);
        // l'attivita' pubblica un aggiornamento e un coupon: il cliente li riceve
        $this->asMember($owner, $b)->postJson('/api/v1/business/updates', ['title' => 'TEST QA Novita', 'body' => 'Aggiornamento di test'])->assertCreated();
        \Illuminate\Support\Facades\Notification::assertSentTo($customer, \App\Notifications\SimpleNotification::class);
        $this->asMember($owner, $b)->postJson('/api/v1/business/coupons', ['code' => 'testqa10', 'title' => 'TEST QA 10%', 'discount_type' => 'percent', 'discount_value' => 10])->assertCreated()->assertJsonPath('data.code', 'TESTQA10');
        $this->asUser($customer)->getJson('/api/v1/me/updates')->assertOk()->assertJsonCount(2, 'data');
        $this->asUser($customer)->getJson('/api/v1/me/coupons')->assertOk()->assertJsonPath('data.0.code', 'TESTQA10');
        $this->asUser($other)->getJson('/api/v1/me/coupons')->assertOk()->assertJsonCount(0, 'data');

        // ordine con coupon
        $o = $this->asUser($customer)->postJson('/api/v1/me/orders', ['slug' => $b->slug, 'items' => [['product_id' => $p1->id, 'quantity' => 4]], 'coupon_code' => 'testqa10', 'notes' => 'TEST QA'])
            ->assertCreated()->assertJsonPath('data.subtotal_cents', 1400)->assertJsonPath('data.discount_cents', 140)->assertJsonPath('data.total_cents', 1260)->json('data');
        $this->assertMatchesRegularExpression('/^ORD-\d{6}$/', $o['number']);
        $this->asUser($customer)->postJson('/api/v1/me/orders', ['slug' => $b->slug, 'items' => [['product_id' => $p1->id, 'quantity' => 1]], 'coupon_code' => 'NONESISTE'])->assertStatus(422);
        $this->asUser($other)->getJson('/api/v1/me/orders/'.$o['id'])->assertStatus(404);
        $this->asUser($other)->postJson('/api/v1/me/orders/'.$o['id'].'/cancel')->assertStatus(404);
        // l'attivita' lo conferma: il cliente non puo' piu' annullarlo; transizioni non valide rifiutate
        $this->asMember($owner, $b)->putJson('/api/v1/business/orders/'.$o['id'].'/status', ['status' => 'completed'])->assertStatus(409); // pending -> completed non ammesso
        $this->asMember($owner, $b)->putJson('/api/v1/business/orders/'.$o['id'].'/status', ['status' => 'confirmed'])->assertOk();
        $this->asUser($customer)->postJson('/api/v1/me/orders/'.$o['id'].'/cancel')->assertStatus(409);
        $this->asMember($owner, $b)->putJson('/api/v1/business/orders/'.$o['id'].'/status', ['status' => 'completed'])->assertOk();
        $this->asUser($customer)->getJson('/api/v1/me/orders')->assertOk()->assertJsonPath('data.0.status', 'completed');
        $this->asUser($customer)->postJson('/api/v1/me/orders/'.$o['id'].'/cancel')->assertStatus(409);
        $o2 = $this->asUser($customer)->postJson('/api/v1/me/orders', ['slug' => $b->slug, 'items' => [['product_id' => $p1->id, 'quantity' => 1]]])->assertCreated()->json('data');
        $this->asUser($customer)->postJson('/api/v1/me/orders/'.$o2['id'].'/cancel')->assertOk()->assertJsonPath('data.status', 'cancelled');

        // messaggi: inviato da cliente autenticato dalla scheda pubblica, risposta dell'attivita' e della piattaforma
        $this->asUser($customer)->postJson('/api/v1/public/businesses/'.$b->slug.'/messages', ['name' => 'TEST QA', 'email' => $customer->email, 'body' => 'TEST QA richiesta informazioni'])->assertCreated();
        $msg = $this->asUser($customer)->getJson('/api/v1/me/messages')->assertOk()->assertJsonCount(1, 'data')->json('data.0');
        $this->asMember($owner, $b)->postJson('/api/v1/business/messages/'.$msg['id'].'/replies', ['body' => 'TEST QA risposta attivita'])->assertCreated();
        $admin = $this->makeUser([], 'admin');
        $this->asUser($admin)->postJson('/api/v1/admin/businesses/'.$b->id.'/messages/'.$msg['id'].'/replies', ['body' => 'TEST QA risposta piattaforma'])->assertCreated();
        $this->asUser($customer)->getJson('/api/v1/me/messages')->assertJsonPath('data.0.unread_replies', 2);
        $thread = $this->asUser($customer)->getJson('/api/v1/me/messages/'.$msg['id'])->assertOk()->json('data');
        $this->assertSame(['business', 'platform'], array_column($thread['replies'], 'sender_type'));
        $this->asUser($customer)->getJson('/api/v1/me/messages')->assertJsonPath('data.0.unread_replies', 0);
        $this->asUser($other)->getJson('/api/v1/me/messages/'.$msg['id'])->assertStatus(404);
        $this->asUser($customer)->postJson('/api/v1/me/messages/'.$msg['id'].'/replies', ['body' => 'TEST QA grazie'])->assertCreated();
        $this->asMember($owner, $b)->getJson('/api/v1/business/messages?status=new')->assertOk()->assertJsonPath('data.0.unread_customer_replies', 1);
        // un messaggio anonimo non finisce nell'area di nessun cliente
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/messages', ['name' => 'TEST QA anonimo', 'email' => 'qa-anon@insegna.test', 'body' => 'TEST QA messaggio anonimo'])->assertCreated();
        $this->asUser($customer)->getJson('/api/v1/me/messages')->assertJsonCount(1, 'data');

        // dashboard, statistiche e analytics del cliente: dati reali
        $this->asUser($customer)->getJson('/api/v1/me/dashboard')->assertOk()->assertJsonPath('data.counts.follows', 1)->assertJsonPath('data.counts.orders_total', 2);
        $this->asUser($customer)->getJson('/api/v1/me/statistics')->assertOk()->assertJsonPath('data.orders.spent_cents', 1260)->assertJsonPath('data.orders.saved_cents', 140)
            ->assertJsonPath('data.messages.sent', 1)->assertJsonPath('data.messages.replies_received', 2);
        $an = $this->asUser($customer)->getJson('/api/v1/me/analytics?months=6')->assertOk()->json('data');
        $this->assertSame(1260, array_sum($an['series']['spent_cents']));
        $this->assertSame($b->name, $an['by_business'][0]['name']);
        // smette di seguire
        $this->asUser($customer)->deleteJson('/api/v1/me/follows/'.$b->id)->assertOk();
        $this->asUser($customer)->getJson('/api/v1/me/follows')->assertJsonCount(0, 'data');
    }

    public function test_admin_bookings_on_business_card(): void
    {
        $admin = $this->makeUser([], 'admin');
        $b = $this->makeBusiness();
        $bk = $this->asUser($admin)->postJson('/api/v1/admin/businesses/'.$b->id.'/bookings', ['customer_name' => 'TEST QA', 'starts_at' => now()->addDays(2)->toIso8601String(), 'status' => 'confirmed', 'party_size' => 3])->assertCreated()->json('data');
        $this->asUser($admin)->getJson('/api/v1/admin/businesses/'.$b->id.'/bookings?from='.now()->toDateString().'&to='.now()->addMonth()->toDateString())->assertOk()->assertJsonCount(1, 'data');
        $this->asUser($admin)->putJson('/api/v1/admin/businesses/'.$b->id.'/bookings/'.$bk['id'], ['status' => 'completed'])->assertOk()->assertJsonPath('data.status', 'completed');
        $this->asUser($admin)->deleteJson('/api/v1/admin/businesses/'.$b->id.'/bookings/'.$bk['id'])->assertOk();
        $this->asUser($this->makeUser([], 'user'))->getJson('/api/v1/admin/businesses/'.$b->id.'/bookings')->assertStatus(403);
    }

    public function test_registration_account_type_and_promotion_to_user(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        $base = ['first_name' => 'TEST', 'last_name' => 'QA', 'password' => 'Password123!', 'password_confirmation' => 'Password123!', 'terms_accepted' => true];
        $c = $this->postJson('/api/v1/auth/register', $base + ['email' => 'qa-cliente@insegna.test'])->assertCreated()->json('data.user');
        $this->assertSame('customer', $c['access_level']);
        $u = $this->postJson('/api/v1/auth/register', $base + ['email' => 'qa-titolare@insegna.test', 'account_type' => 'user'])->assertCreated()->json('data.user');
        $this->assertSame('user', $u['access_level']);
        // un cliente che registra un'attivita' diventa "user"
        $cust = User::where('email', 'qa-cliente@insegna.test')->first();
        $this->makeBusiness($cust);
        $this->assertSame('user', $cust->fresh()->accessLevel());
        $this->assertFalse($cust->fresh()->hasPlatformRole('customer'));
    }

    public function test_existing_accounts_mapping_is_additive(): void
    {
        $legacySuper = $this->makeUser();
        $legacySuper->roles()->attach(Role::where('name', 'super_admin')->value('id'), ['created_at' => now()]);
        $owner = $this->makeUser();
        $this->makeBusiness($owner);
        $plain = $this->makeUser();
        $before = DB::table('user_roles')->count();
        $out = RoleCatalog::mapUsers(Role::pluck('id', 'name')->all());
        $this->assertSame(1, $out['super_admin_to_admin']);
        $this->assertTrue($legacySuper->fresh()->hasPlatformRole('super_admin', 'admin'));
        $this->assertTrue($owner->fresh()->hasPlatformRole('user'));
        $this->assertTrue($plain->fresh()->hasPlatformRole('customer'));
        $this->assertGreaterThan($before, DB::table('user_roles')->count());
        // idempotente
        $again = RoleCatalog::mapUsers(Role::pluck('id', 'name')->all());
        $this->assertSame(['super_admin_to_admin' => 0, 'mapped_user' => 0, 'mapped_customer' => 0], $again);
    }

    public function test_user_and_customer_cannot_manage_business_team(): void
    {
        $admin = $this->makeUser([], 'admin');
        $owner = $this->makeUser([], 'user');
        $customer = $this->makeUser([], 'customer');
        $b = $this->makeBusiness($owner, 'BUSINESS');
        $member = $this->makeUser([], 'user');
        // il titolare (livello user) non elenca, invita, modifica o rimuove i membri del team
        $this->asMember($owner, $b)->getJson('/api/v1/businesses/'.$b->id.'/members')->assertStatus(403);
        $this->asMember($owner, $b)->postJson('/api/v1/businesses/'.$b->id.'/invitations', ['email' => 'qa-team@insegna.test', 'role' => 'business_editor'])->assertStatus(403);
        $this->asMember($owner, $b)->putJson('/api/v1/businesses/'.$b->id.'/members/'.$member->id, ['grant' => []])->assertStatus(403);
        $this->asMember($owner, $b)->deleteJson('/api/v1/businesses/'.$b->id.'/members/'.$member->id)->assertStatus(403);
        // il customer non e' membro: il tenant risponde 404 (non rivela l'attivita')
        $this->asMember($customer, $b)->getJson('/api/v1/businesses/'.$b->id.'/members')->assertStatus(404);
        // lo staff di piattaforma puo' elencare i membri
        $this->asMember($admin, $b)->getJson('/api/v1/businesses/'.$b->id.'/members')->assertOk();
        $this->asUser($owner)->putJson('/api/v1/admin/settings', ['values' => ['site.name' => 'X']])->assertStatus(403);
        $this->asUser($owner)->getJson('/api/v1/admin/users')->assertStatus(403);
        $this->asUser($customer)->getJson('/api/v1/admin/settings')->assertStatus(403);
    }
}
