<?php

namespace Tests\Feature;

use App\Models\BusinessReview;
use App\Models\Setting;
use App\Models\User;
use App\Notifications\StaffAlert;
use App\Services\Settings\SettingsService;
use App\Support\Security\Totp;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SettingsTest extends TestCase
{
    private function set(array $values, ?User $by = null): void
    {
        app(SettingsService::class)->update($values, [], $by ?? $this->makeUser([], 'super_admin'));
    }

    public function test_catalog_validation_secrets_and_audit(): void
    {
        $super = $this->makeUser([], 'super_admin');
        $groups = $this->asUser($super)->getJson('/api/v1/admin/settings')->assertOk()->json('data.groups');
        $keys = collect($groups)->pluck('key')->all();
        foreach (['general', 'company', 'branding', 'social', 'seo', 'tracking', 'google', 'mail', 'notifications', 'telegram', 'whatsapp', 'newsletter', 'ai', 'payments', 'moderation', 'directory', 'sites', 'uploads', 'security', 'gdpr'] as $g) {
            $this->assertContains($g, $keys);
        }
        // validazione per tipo
        $this->putJson('/api/v1/admin/settings', ['values' => ['brand.color_primary' => 'blu']])->assertStatus(422)->assertJsonStructure(['error' => ['details' => ['fields' => ['brand.color_primary']]]]);
        $this->putJson('/api/v1/admin/settings', ['values' => ['tracking.ga4_id' => 'UA-123']])->assertStatus(422);
        $this->putJson('/api/v1/admin/settings', ['values' => ['chiave.inventata' => 1]])->assertStatus(422);
        $this->putJson('/api/v1/admin/settings', ['values' => ['google.maps_provider' => 'google']])->assertStatus(422); // chiave obbligatoria
        // salvataggio
        $this->putJson('/api/v1/admin/settings', ['values' => ['brand.color_primary' => '#112233', 'site.name' => 'TEST QA Portale', 'notify.emails' => "staff@insegna.test\nqa@insegna.test",
            'stripe.secret_key' => 'sk_test_TESTQA1234567890', 'mail.password' => 'smtp-TEST-QA']])->assertOk();
        $this->assertSame('#112233', app(SettingsService::class)->get('brand.color_primary'));
        $this->assertSame(['staff@insegna.test', 'qa@insegna.test'], app(SettingsService::class)->get('notify.emails'));
        // segreti cifrati e mai restituiti
        $raw = Setting::where('key', 'stripe.secret_key')->value('value');
        $this->assertNotSame('sk_test_TESTQA1234567890', $raw);
        $this->assertSame('sk_test_TESTQA1234567890', Crypt::decryptString($raw));
        $body = $this->getJson('/api/v1/admin/settings')->assertOk()->getContent();
        $this->assertStringNotContainsString('sk_test_TESTQA', $body);
        $f = collect($this->getJson('/api/v1/admin/settings')->json('data.groups'))->firstWhere('key', 'payments')['fields'];
        $this->assertTrue(collect($f)->firstWhere('key', 'stripe.secret_key')['is_set']);
        // segreto vuoto = invariato; clear = rimosso
        $this->putJson('/api/v1/admin/settings', ['values' => ['stripe.secret_key' => '']])->assertOk();
        $this->assertSame('sk_test_TESTQA1234567890', app(SettingsService::class)->storedValue('stripe.secret_key'));
        $this->putJson('/api/v1/admin/settings', ['values' => [], 'clear' => ['stripe.secret_key']])->assertOk();
        $this->assertNull(app(SettingsService::class)->storedValue('stripe.secret_key'));
        // registro: solo chiavi
        $log = \App\Models\AuditLog::where('action', 'admin.settings.updated')->latest('id')->get();
        $this->assertStringNotContainsString('smtp-TEST-QA', $log->toJson());
        // editor con la voce "Impostazioni" limitata dall'admin
        $admin = $this->makeUser([], 'editor');
        foreach (['impostazioni', 'edit-home'] as $k) { \Illuminate\Support\Facades\DB::table('role_section_access')->insert(['role_id' => \App\Models\Role::where('name', 'editor')->value('id'), 'section_key' => $k, 'enabled' => 0]); }
        $this->asUser($admin)->getJson('/api/v1/admin/settings')->assertStatus(403);
        $this->putJson('/api/v1/admin/settings', ['values' => ['site.name' => 'X']])->assertStatus(403);
    }

    public function test_public_settings_and_runtime_config(): void
    {
        $this->set(['brand.color_accent' => '#FF0000', 'stripe.secret_key' => 'sk_test_TESTQA1234567890', 'mail.host' => 'smtp.test-qa.local', 'mail.port' => 2525,
            'mail.from_address' => 'noreply@test-qa.local', 'company.legal_name' => 'TEST QA S.r.l.', 'company.vat_number' => '01234567890', 'security.token_ttl_days' => 7]);
        $pub = $this->getJson('/api/v1/public/settings')->assertOk()->json('data');
        $this->assertSame('#FF0000', $pub['brand.color_accent']);
        $this->assertArrayNotHasKey('stripe.secret_key', $pub);
        $this->assertArrayNotHasKey('mail.host', $pub);
        $this->assertTrue($pub['payments.enabled']);
        $this->assertSame('smtp.test-qa.local', config('mail.mailers.smtp.host'));
        $this->assertSame(2525, config('mail.mailers.smtp.port'));
        $this->assertSame('noreply@test-qa.local', config('mail.from.address'));
        $this->assertSame('sk_test_TESTQA1234567890', config('services.stripe.secret'));
        $this->assertSame('TEST QA S.r.l.', config('insegna.issuer.name'));
        $this->assertSame(7 * 1440, config('sanctum.expiration'));
        // toggle Stripe: spegne anche il flag pubblico derivato payments.enabled
        $this->set(['payments.stripe_enabled' => false]);
        $this->assertFalse($this->getJson('/api/v1/public/settings')->json('data')['payments.enabled']);
    }

    public function test_logo_upload(): void
    {
        Storage::fake('public');
        $super = $this->makeUser([], 'super_admin');
        $r = $this->asUser($super)->post('/api/v1/admin/settings/media', ['key' => 'brand.logo', 'file' => UploadedFile::fake()->image('logo.png', 200, 60)], ['Accept' => 'application/json'])->assertOk()->json('data');
        Storage::disk('public')->assertExists($r['value']);
        $this->assertSame($r['url'], $this->getJson('/api/v1/public/settings')->json('data')['brand.logo']);
        $this->post('/api/v1/admin/settings/media', ['key' => 'site.name', 'file' => UploadedFile::fake()->image('x.png')], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_registration_switch_password_policy_and_maintenance(): void
    {
        $payload = ['first_name' => 'Test', 'last_name' => 'QA', 'email' => 'qa-closed@insegna.test', 'password' => 'Segreta12345', 'password_confirmation' => 'Segreta12345', 'terms_accepted' => true];
        $this->set(['site.registration_open' => false]);
        $this->postJson('/api/v1/auth/register', $payload)->assertStatus(403)->assertJsonPath('error.code', 'REGISTRATION_CLOSED');
        $this->set(['site.registration_open' => true, 'security.password_min_length' => 14]);
        $this->postJson('/api/v1/auth/register', $payload)->assertStatus(422)->assertJsonStructure(['error' => ['details' => ['fields' => ['password']]]]);
        $this->postJson('/api/v1/auth/register', ['password' => 'SegretaLunga12345', 'password_confirmation' => 'SegretaLunga12345'] + $payload)->assertCreated();
        // manutenzione: scritture bloccate, login e backoffice consentiti
        $this->set(['site.maintenance_mode' => true, 'site.maintenance_message' => 'TEST QA manutenzione']);
        $u = $this->makeUser();
        $this->asUser($u)->putJson('/api/v1/account', ['first_name' => 'Nuovo'])->assertStatus(503)->assertJsonPath('error.message', 'TEST QA manutenzione');
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123'])->assertOk();
        $this->getJson('/api/v1/public/settings')->assertOk()->assertJsonPath('data', fn ($d) => $d['site.maintenance_mode'] === true);
        $admin = $this->makeUser([], 'super_admin');
        $this->asUser($admin)->putJson('/api/v1/account', ['first_name' => 'Admin'])->assertOk();
    }

    public function test_recaptcha_on_login(): void
    {
        $this->set(['recaptcha.enabled' => true, 'recaptcha.site_key' => 'TESTQA-site-key', 'recaptcha.secret_key' => 'TESTQA-secret', 'recaptcha.min_score' => 0.5]);
        $u = $this->makeUser();
        Http::fake(['www.google.com/recaptcha/*' => Http::sequence()->push(['success' => true, 'score' => 0.1, 'action' => 'login'])->push(['success' => true, 'score' => 0.9, 'action' => 'login'])]);
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123'])->assertStatus(422)->assertJsonPath('error.code', 'RECAPTCHA_FAILED'); // senza token
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123'], ['X-Recaptcha-Token' => 'tok'])->assertStatus(422); // punteggio basso
        $this->postJson('/api/v1/auth/login', ['email' => $u->email, 'password' => 'Password123'], ['X-Recaptcha-Token' => 'tok'])->assertOk();
        Http::assertSent(fn ($req) => $req['secret'] === 'TESTQA-secret' && $req['response'] === 'tok');
        $this->assertTrue($this->getJson('/api/v1/public/settings')->json('data')['recaptcha.enabled']);
    }

    public function test_totp_rfc6238_vector(): void
    {
        $secret = Totp::base32Encode('12345678901234567890');
        $this->assertSame('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', $secret);
        $this->assertSame('287082', Totp::code($secret, 59));
        $this->assertSame('081804', Totp::code($secret, 1111111109));
        $this->assertTrue(Totp::verify($secret, '287082', 1, 59));
        $this->assertFalse(Totp::verify($secret, '000000', 1, 59));
    }

    public function test_two_factor_login_and_admin_requirement(): void
    {
        $admin = $this->makeUser([], 'admin');
        $this->set(['security.admin_2fa_required' => true]);
        $this->asUser($admin)->getJson('/api/v1/admin/dashboard')->assertStatus(403)->assertJsonPath('error.code', 'TWO_FACTOR_REQUIRED');
        $setup = $this->asUser($admin)->postJson('/api/v1/account/two-factor/setup')->assertOk()->json('data');
        $this->assertStringStartsWith('otpauth://totp/', $setup['otpauth_uri']);
        $this->assertStringContainsString('<svg', $setup['qr_svg']);
        $this->postJson('/api/v1/account/two-factor/confirm', ['code' => '000000'])->assertStatus(422);
        $codes = $this->postJson('/api/v1/account/two-factor/confirm', ['code' => Totp::code($setup['secret'])])->assertOk()->json('data.recovery_codes');
        $this->assertCount(8, $codes);
        // login in due passi
        $this->app['auth']->forgetGuards();
        $step = $this->withHeaders(['Authorization' => ''])->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'Password123'])->assertOk()->json('data');
        $this->assertTrue($step['two_factor_required']);
        $this->assertArrayNotHasKey('token', $step);
        $this->postJson('/api/v1/auth/two-factor', ['challenge' => $step['challenge'], 'code' => '123456'])->assertStatus(422);
        $token = $this->postJson('/api/v1/auth/two-factor', ['challenge' => $step['challenge'], 'recovery_code' => $codes[0]])->assertOk()->json('data.token');
        $this->postJson('/api/v1/auth/two-factor', ['challenge' => $step['challenge'], 'recovery_code' => $codes[0]])->assertStatus(422); // monouso
        $this->app['auth']->forgetGuards();
        $this->withHeaders(['Authorization' => 'Bearer '.$token])->getJson('/api/v1/admin/dashboard')->assertOk();
        $this->postJson('/api/v1/auth/two-factor', ['challenge' => 'manomesso', 'code' => '123456'])->assertStatus(401);
        // disattivazione con password
        $this->deleteJson('/api/v1/account/two-factor', ['password' => 'sbagliata'])->assertStatus(422);
        $this->deleteJson('/api/v1/account/two-factor', ['password' => 'Password123'])->assertOk()->assertJsonPath('data.enabled', false);
    }

    public function test_custom_roles_and_granular_permissions(): void
    {
        $super = $this->makeUser([], 'super_admin');
        $roles = $this->asUser($super)->postJson('/api/v1/admin/roles', ['label' => 'TEST QA Moderatore', 'permissions' => ['admin.moderation.manage']])->assertCreated()->json('data');
        $role = collect($roles)->firstWhere('label', 'TEST QA Moderatore');
        $this->assertSame(['admin.moderation.manage'], $role['permissions']);
        // i ruoli personalizzati (assegnati a livello dati: l'API assegna solo admin/editor/user/customer) valgono come editor
        $mod = $this->makeUser();
        $mod->roles()->attach($role['id'], ['created_at' => now()]);
        $this->putJson('/api/v1/admin/users/'.$mod->id, ['platform_roles' => [$role['name']]])->assertStatus(422);
        $this->asUser($mod)->getJson('/api/v1/admin/reviews')->assertOk();
        $this->asUser($mod)->getJson('/api/v1/admin/users')->assertStatus(403);
        $this->asUser($mod)->getJson('/api/v1/admin/categories')->assertStatus(403);
        $this->asUser($mod)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.platform_permissions', ['admin.moderation.manage'])
            ->assertJsonPath('data.access_level', 'editor')->assertJsonPath('data.admin_sections', ['recensioni', 'ticket', 'siti']);
        // il ruolo assegnato non si elimina; i ruoli di sistema mai
        $this->asUser($super)->deleteJson('/api/v1/admin/roles/'.$role['id'])->assertStatus(409)->assertJsonPath('error.code', 'ROLE_IN_USE');
        $adminRole = collect($roles)->firstWhere('name', 'admin');
        $this->assertTrue($adminRole['locked']);
        $this->deleteJson('/api/v1/admin/roles/'.$adminRole['id'])->assertStatus(409)->assertJsonPath('error.code', 'ROLE_SYSTEM');
        // l'admin ha sempre tutti i permessi: la sua matrice e' bloccata
        $this->putJson('/api/v1/admin/roles/'.$adminRole['id'], ['permissions' => []])->assertStatus(409)->assertJsonPath('error.code', 'ROLE_LOCKED');
        // matrice: togliere un permesso all'editor ha effetto
        $editorRole = collect($roles)->firstWhere('name', 'editor');
        $editor = $this->makeUser([], 'editor');
        $this->asUser($editor)->getJson('/api/v1/admin/audit-logs')->assertOk();
        $perms = array_values(array_diff($editorRole['permissions'], ['admin.audit.view']));
        $this->asUser($super)->putJson('/api/v1/admin/roles/'.$editorRole['id'], ['permissions' => $perms])->assertOk();
        $this->asUser($editor)->getJson('/api/v1/admin/audit-logs')->assertStatus(403);
        // utenti staff: creazione ed eliminazione
        Notification::fake();
        $u = $this->asUser($super)->postJson('/api/v1/admin/users', ['first_name' => 'TEST', 'last_name' => 'QA Staff', 'email' => 'qa-staff@insegna.test', 'platform_roles' => ['editor'], 'send_invite' => true])->assertCreated()->json('data');
        Notification::assertSentTo(User::find($u['id']), \Illuminate\Auth\Notifications\ResetPassword::class);
        $this->deleteJson('/api/v1/admin/users/'.$super->id)->assertStatus(409);
        $this->deleteJson('/api/v1/admin/users/'.$u['id'])->assertOk();
        $this->assertSoftDeleted('users', ['id' => $u['id']]);
    }

    public function test_moderation_settings_and_staff_notifications(): void
    {
        Notification::fake();
        Http::fake(['api.telegram.org/*' => Http::response(['ok' => true])]);
        $this->set(['notify.emails' => ['staff@insegna.test'], 'notify.via_telegram' => true, 'telegram.bot_token' => '123456789:AAEhBP0av18TESTQA-abcdefghijklmnopqrs', 'telegram.chat_id' => '-100123456',
            'reviews.auto_approve' => true, 'reviews.banned_words' => "truffa\nschifo", 'reviews.min_length' => 30, 'reports.auto_hide_threshold' => 2]);
        $b = $this->publish($this->makeBusiness());
        $c1 = $this->makeUser();
        $this->asUser($c1)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 5, 'body' => 'TEST QA troppo corta'])->assertStatus(422);
        $ok = $this->asUser($c1)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 5, 'body' => 'TEST QA servizio eccellente, personale gentile e veloce.'])->assertCreated()->json('data');
        $this->assertSame('approved', $ok['status']);
        $c2 = $this->makeUser();
        $bad = $this->asUser($c2)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 1, 'body' => 'TEST QA una vera TRUFFA, sconsigliato a tutti i clienti.'])->assertCreated()->json('data');
        $this->assertSame('pending', $bad['status']);
        Notification::assertSentOnDemand(StaffAlert::class, fn ($n, $ch, $notifiable) => $n->title === 'Nuova recensione da moderare' && $notifiable->routes['mail'] === ['staff@insegna.test']);
        // segnalazioni: soglia di occultamento automatico
        $this->postJson('/api/v1/public/reports', ['type' => 'business_review', 'id' => $ok['id'], 'reason' => 'fake', 'message' => 'TEST QA'])->assertCreated();
        $this->assertSame('approved', BusinessReview::withoutGlobalScopes()->find($ok['id'])->status);
        $this->postJson('/api/v1/public/reports', ['type' => 'business_review', 'id' => $ok['id'], 'reason' => 'fake', 'message' => 'TEST QA'])->assertCreated();
        $this->assertSame('hidden', BusinessReview::withoutGlobalScopes()->find($ok['id'])->status);
        Http::assertSent(fn ($r) => str_contains($r->url(), '/sendMessage') && $r['chat_id'] === '-100123456' && str_contains($r['text'], 'Nuova segnalazione'));
    }

    public function test_newsletter_openai_and_integration_tests(): void
    {
        Http::fake([
            'us21.api.mailchimp.com/*' => Http::response(['id' => 'x', 'name' => 'TEST QA Audience']),
            'api.openai.com/*' => Http::response(['choices' => [['message' => ['content' => 'TEST QA descrizione generata']]]]),
        ]);
        $this->set(['newsletter.provider' => 'mailchimp', 'mailchimp.api_key' => str_repeat('a', 32).'-us21', 'mailchimp.list_id' => 'abc123def',
            'openai.enabled' => true, 'openai.api_key' => 'sk-TESTQA'.str_repeat('x', 30)]);
        $this->postJson('/api/v1/auth/register', ['first_name' => 'Test', 'last_name' => 'QA', 'email' => 'qa-news@insegna.test', 'password' => 'Segreta12345',
            'password_confirmation' => 'Segreta12345', 'terms_accepted' => true, 'marketing_consent' => true])->assertCreated();
        Http::assertSent(fn ($r) => $r->method() === 'PUT' && str_contains($r->url(), '/lists/abc123def/members/'.md5('qa-news@insegna.test')) && $r['status_if_new'] === 'pending');
        // suggerimento AI nella scheda
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->postJson('/api/v1/business/ai/suggest', ['target' => 'short_description'])->assertOk()->assertJsonPath('data.text', 'TEST QA descrizione generata');
        $this->assertTrue($this->getJson('/api/v1/public/settings')->json('data')['openai.enabled']);
        // pulsanti "Prova" del pannello
        $super = $this->makeUser([], 'super_admin');
        $this->asUser($super)->postJson('/api/v1/admin/settings/test/newsletter')->assertOk()->assertJsonPath('data.message', 'Connessione a Mailchimp riuscita: audience "TEST QA Audience"');
        $this->postJson('/api/v1/admin/settings/test/mail')->assertOk();
        $this->postJson('/api/v1/admin/settings/test/telegram')->assertStatus(422)->assertJsonPath('error.code', 'INTEGRATION_NOT_CONFIGURED');
        $this->postJson('/api/v1/admin/settings/test/stripe')->assertStatus(422);
    }

    public function test_seo_uploads_domains_invoice_and_gdpr_settings(): void
    {
        $this->set(['seo.indexing_enabled' => false]);
        $this->assertSame("User-agent: *\nDisallow: /\n", $this->get('/api/v1/public/robots.txt')->getContent());
        $this->set(['seo.indexing_enabled' => true, 'seo.sitemap_enabled' => false]);
        $this->assertStringNotContainsString('Sitemap:', $this->get('/api/v1/public/robots.txt')->getContent());
        $this->getJson('/api/v1/public/sitemap.xml')->assertStatus(404);
        // formati upload
        Storage::fake('public');
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->set(['uploads.allowed_types' => ['png']]);
        $this->asMember($o, $b)->post('/api/v1/business/media', ['file' => UploadedFile::fake()->image('a.jpg'), 'collection' => 'gallery'], ['Accept' => 'application/json'])->assertStatus(422);
        // domini personalizzati disattivati
        $this->set(['sites.custom_domains_enabled' => false]);
        $this->expectsDomainsDisabled($b);
        // ricevute: prefisso e aliquota
        $this->set(['billing.invoice_prefix' => 'TQA', 'billing.vat_rate' => 10]);
        $inv = app(\App\Services\Billing\InvoiceService::class)->issue($b, null, 'TEST QA', 11000, null);
        $this->assertStringStartsWith('TQA-'.now()->format('Y').'/', $inv->number);
        $this->assertSame(10000, $inv->subtotal_cents);
        // GDPR: anonimizzazione account eliminati
        $gone = $this->makeUser(['first_name' => 'Da', 'last_name' => 'Anonimizzare']);
        $gone->delete();
        User::withTrashed()->whereKey($gone->id)->update(['deleted_at' => now()->subDays(40)]);
        $this->artisan('insegna:maintenance')->assertSuccessful();
        $this->assertStringStartsWith('deleted-', User::withTrashed()->find($gone->id)->email);
    }

    private function expectsDomainsDisabled($b): void
    {
        $this->assertFalse(app(SettingsService::class)->bool('sites.custom_domains_enabled'));
        $site = new \App\Models\Website(['business_id' => $b->id]); // il controllo avviene prima di qualsiasi scrittura
        try {
            app(\App\Services\Domains\DomainService::class)->add($b, $site, ['hostname' => 'www.test-qa.it']);
            $this->fail('Doveva essere bloccato');
        } catch (\App\Exceptions\ApiException $e) {
            $this->assertSame('CUSTOM_DOMAINS_DISABLED', $e->errorCode);
        }
    }

    public function test_category_parent_selector_rejects_cycles_atomically(): void
    {
        $admin = $this->makeUser([], 'admin');
        $root = $this->asUser($admin)->postJson('/api/v1/admin/categories', ['name' => 'TEST QA Radice', 'is_active' => true])->assertCreated()->json('data');
        $child = $this->postJson('/api/v1/admin/categories', ['name' => 'TEST QA Figlia', 'parent_id' => $root['id'], 'is_active' => true])->assertCreated()->json('data');
        $this->assertSame(1, $child['depth']);
        // la radice non puo' diventare figlia della propria sottocategoria: 422 sul campo e nessuna modifica salvata
        $this->putJson('/api/v1/admin/categories/'.$root['id'], ['name' => 'TEST QA Radice', 'parent_id' => $child['id'], 'is_active' => true])
            ->assertStatus(422)->assertJsonStructure(['error' => ['details' => ['fields' => ['parent_id']]]]);
        $this->assertNull(\App\Models\Category::find($root['id'])->parent_id);
        $this->putJson('/api/v1/admin/categories/'.$root['id'], ['name' => 'TEST QA Radice', 'parent_id' => $root['id'], 'is_active' => true])->assertStatus(422);
        // lista completa (fino a 200) per il selettore ad albero
        $this->getJson('/api/v1/admin/categories?per_page=200')->assertOk()->assertJsonPath('meta.pagination.per_page', 200);
    }
}
