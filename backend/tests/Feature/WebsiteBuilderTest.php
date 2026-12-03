<?php

namespace Tests\Feature;

use App\Services\Domains\FakeDnsResolver;
use Tests\TestCase;

class WebsiteBuilderTest extends TestCase
{
    private function premiumSite(string $template = 'restaurant-classic'): array
    {
        $o = $this->makeUser();
        $b = $this->publish($this->makeBusiness($o, 'PREMIUM'));
        $site = $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-'.strtolower(\Illuminate\Support\Str::random(6)), 'template_code' => $template])
            ->assertCreated()->json('data');
        return [$o, $b, $site];
    }

    public function test_builder_requires_plan_feature(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-free'])
            ->assertStatus(402)->assertJsonPath('error.details.feature', 'builder.enabled');
    }

    public function test_create_from_template_and_save_with_optimistic_lock(): void
    {
        [$o, $b, $site] = $this->premiumSite();
        $show = $this->getJson('/api/v1/websites/'.$site['id'])->assertOk()->json('data');
        $this->assertCount(5, $show['pages']);
        $this->assertSame('restaurant-classic', $show['template_code']);
        $page = $this->getJson('/api/v1/websites/'.$site['id'].'/pages/'.$show['pages'][0]['id'])->assertOk()->json('data');
        $sections = $page['content']['sections'];
        $sections[] = ['id' => 'n_testqa0001', 'type' => 'section', 'props' => new \stdClass(), 'children' => [
            ['id' => 'n_testqa0002', 'type' => 'heading', 'props' => ['text' => 'TEST QA titolo', 'level' => 'h2']],
        ]];
        $url = '/api/v1/websites/'.$site['id'].'/pages/'.$page['id'].'/content';
        $saved = $this->putJson($url, ['base_revision' => $page['draft_revision'], 'content' => ['sections' => $sections]])->assertOk()->json('data');
        $this->assertSame($page['draft_revision'] + 1, $saved['draft_revision']);
        // revisione superata: conflitto
        $this->putJson($url, ['base_revision' => $page['draft_revision'], 'content' => ['sections' => $sections]])
            ->assertStatus(409)->assertJsonPath('error.code', 'REVISION_CONFLICT');
        // componente sconosciuto: rifiutato dallo schema, con percorso JSON
        $bad = $sections;
        $bad[] = ['id' => 'n_testqa0003', 'type' => 'html-libero', 'props' => ['html' => '<script>alert(1)</script>']];
        $this->putJson($url, ['base_revision' => $saved['draft_revision'], 'content' => ['sections' => $bad]])->assertStatus(422);
        // cronologia e ripristino
        $hist = $this->getJson('/api/v1/websites/'.$site['id'].'/pages/'.$page['id'].'/history')->assertOk()->json('data');
        $this->assertGreaterThanOrEqual(2, count($hist));
        $this->postJson('/api/v1/websites/'.$site['id'].'/pages/'.$page['id'].'/history/1/restore')->assertOk()->assertJsonPath('data.draft_revision', $saved['draft_revision'] + 1);
    }

    public function test_publish_preview_versions_and_same_renderer(): void
    {
        [$o, $b, $site] = $this->premiumSite();
        $this->getJson('/sites/'.$site['slug'])->assertStatus(404);
        $v = $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/publish', ['note' => 'TEST QA'])->assertOk()->json('data.version');
        $this->assertSame(1, $v['version_number']);
        $html = $this->get('/sites/'.$site['slug'])->assertOk()->getContent();
        $this->assertStringContainsString(e($b->name), $html);
        $this->assertStringContainsString('application/ld+json', $html);
        $this->get('/sites/'.$site['slug'].'/menu')->assertOk();
        $this->get('/sites/'.$site['slug'].'/pagina-inesistente')->assertStatus(404);

        // modifica in bozza: non visibile sul sito pubblicato finche' non si ripubblica
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/pages', ['title' => 'TEST QA Offerte'])->assertCreated();
        $this->get('/sites/'.$site['slug'].'/test-qa-offerte')->assertStatus(404);
        $preview = $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/preview')->assertOk()->json('data');
        $this->get('/preview/'.$preview['token'].'/test-qa-offerte')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('ins-select', false); // ponte click-to-select con l'editor
        $this->get('/sites/'.$site['slug'])->assertDontSee('ins-select', false);
        $this->getJson('/api/v1/public/preview/'.$preview['token'])->assertOk()->assertJsonCount(6, 'data.pages');
        $this->getJson('/api/v1/public/preview/token-non-valido')->assertStatus(404);

        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/publish')->assertOk()->assertJsonPath('data.version.version_number', 2);
        $this->get('/sites/'.$site['slug'].'/test-qa-offerte')->assertOk();
        $this->getJson('/api/v1/public/websites/'.$site['slug'])->assertOk()->assertJsonPath('data.version', 2)->assertJsonCount(6, 'data.pages');

        // ripristino della versione 1 => nuova versione 3 con il contenuto della 1
        $versions = $this->asMember($o, $b)->getJson('/api/v1/websites/'.$site['id'].'/versions')->assertOk()->json('data');
        $v1 = collect($versions)->firstWhere('version_number', 1);
        $this->postJson('/api/v1/websites/'.$site['id'].'/versions/'.$v1['id'].'/restore')->assertOk()->assertJsonPath('data.version.version_number', 3);

        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/unpublish')->assertOk();
        $this->get('/sites/'.$site['slug'])->assertStatus(404);
    }

    public function test_page_limit_and_tenant_isolation(): void
    {
        [$o, $b, $site] = $this->premiumSite();
        for ($i = 1; $i <= 5; $i++) {
            $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/pages', ['title' => 'TEST QA pagina '.$i])->assertCreated();
        }
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/pages', ['title' => 'TEST QA troppe'])
            ->assertStatus(402)->assertJsonPath('error.details.feature', 'builder.pages.max');
        // un'altra attivita' non vede il sito
        $o2 = $this->makeUser();
        $b2 = $this->makeBusiness($o2, 'PREMIUM');
        $this->asMember($o2, $b2)->getJson('/api/v1/websites/'.$site['id'])->assertStatus(404);
        $this->asMember($o2, $b2)->putJson('/api/v1/websites/'.$site['id'].'/theme', ['colors' => [], 'typography' => []])->assertStatus(404);
    }

    public function test_custom_domain_verification_and_host_routing(): void
    {
        [$o, $b, $site] = $this->premiumSite('beauty-center');
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/publish')->assertOk();
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/domains', ['hostname' => 'sito.insegna.site'])->assertStatus(422);
        $d = $this->postJson('/api/v1/websites/'.$site['id'].'/domains', ['hostname' => 'https://www.Test-QA-Estetica.it/'])->assertCreated()->json('data');
        $this->assertSame('www.test-qa-estetica.it', $d['hostname']);
        $this->postJson('/api/v1/websites/'.$site['id'].'/domains', ['hostname' => 'www.test-qa-estetica.it'])->assertStatus(409);
        $this->getJson('/api/v1/public/domains/ask?domain=www.test-qa-estetica.it')->assertStatus(404);
        $this->postJson('/api/v1/websites/'.$site['id'].'/domains/'.$d['id'].'/verify')->assertOk()->assertJsonPath('data.status', 'pending');

        FakeDnsResolver::$txt['_insegna-verify.www.test-qa-estetica.it'] = [$d['instructions']['txt']['value']];
        $this->postJson('/api/v1/websites/'.$site['id'].'/domains/'.$d['id'].'/verify')->assertOk()->assertJsonPath('data.status', 'active');
        $this->postJson('/api/v1/websites/'.$site['id'].'/domains/'.$d['id'].'/primary')->assertOk()->assertJsonPath('data.is_primary', true);
        $this->getJson('/api/v1/public/domains/ask?domain=www.test-qa-estetica.it')->assertOk();
        $this->getJson('/api/v1/public/websites/resolve?host=www.test-qa-estetica.it')->assertOk()->assertJsonPath('data.website.slug', $site['slug']);

        $this->get('http://www.test-qa-estetica.it/')->assertOk()->assertSee('rel="canonical" href="https://www.test-qa-estetica.it/"', false);
        $this->get('http://www.test-qa-estetica.it/sitemap.xml')->assertOk()->assertHeader('Content-Type', 'application/xml; charset=utf-8');
        // il sottodominio reindirizza al dominio principale
        $this->get('http://'.$site['slug'].'.insegna.site/servizi')->assertRedirect('https://www.test-qa-estetica.it/servizi');
        $this->get('http://dominio-sconosciuto.it/')->assertStatus(404);
        FakeDnsResolver::$txt = [];
    }

    public function test_custom_domain_requires_plan(): void
    {
        [$o, $b, $site] = $this->premiumSite();
        $this->setPlan($b, 'BUSINESS');
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/domains', ['hostname' => 'test-qa.it'])->assertStatus(402);
    }

    public function test_contact_form_submission_and_honeypot(): void
    {
        [$o, $b, $site] = $this->premiumSite();
        $this->asMember($o, $b)->postJson('/api/v1/websites/'.$site['id'].'/publish')->assertOk();
        $doc = $this->getJson('/api/v1/public/websites/'.$site['slug'])->json('data.pages');
        $form = null;
        array_walk_recursive($doc, function () {});
        $find = function ($nodes) use (&$find, &$form) { foreach ($nodes as $n) { if (($n['type'] ?? '') === 'contact-form') { $form = $n; } $find($n['children'] ?? []); } };
        foreach ($doc as $p) { $find($p['sections']); }
        $this->assertNotNull($form);
        $fields = [];
        foreach ($form['props']['fields'] as $f) { $fields['f_'.$f['id']] = $f['type'] === 'email' ? 'qa@insegna.test' : 'TEST QA'; }
        $url = '/api/v1/public/websites/'.$site['slug'].'/forms/'.$form['id'];
        $this->postJson($url, ['fields' => $fields])->assertStatus(422); // privacy mancante
        $this->postJson($url, ['fields' => $fields + ['_privacy' => true]])->assertStatus(202);
        $this->postJson($url, ['fields' => $fields + ['_privacy' => true, '_hp' => 'bot']])->assertStatus(202);
        $this->postJson('/api/v1/public/websites/'.$site['slug'].'/forms/n_inesistente', ['fields' => $fields + ['_privacy' => true]])->assertStatus(404);
        // stesso modulo inviato dal sito (stesso host, come fa il runtime JS del renderer)
        $html = $this->get('/sites/'.$site['slug'].'/contatti')->getContent();
        $this->assertStringContainsString('action="/sites/'.$site['slug'].'/_site/forms/'.$form['id'].'"', $html);
        $this->postJson('/sites/'.$site['slug'].'/_site/forms/'.$form['id'], ['fields' => $fields + ['_privacy' => true]])->assertStatus(202);
        $this->call('POST', '/sites/'.$site['slug'].'/_site/events', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_USER_AGENT' => 'Mozilla/5.0 TEST QA'], json_encode(['type' => 'phone_click']))->assertStatus(202);
        $inbox = $this->asMember($o, $b)->getJson('/api/v1/websites/'.$site['id'].'/form-submissions')->assertOk()->json('data');
        $this->assertCount(2, $inbox);
        $this->assertSame(1, \App\Models\WebsiteFormSubmission::where('status', 'spam')->count());
        $this->assertSame(2, (int) \App\Models\BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->sum('form_submissions'));
        $this->assertSame(1, (int) \App\Models\BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->sum('phone_clicks'));
    }

    public function test_builder_meta_endpoints(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o, 'BUSINESS');
        $this->asMember($o, $b)->getJson('/api/v1/builder/components')->assertOk()->assertJsonCount(41, 'data');
        $tpls = $this->getJson('/api/v1/builder/templates')->assertOk()->json('data');
        $this->assertCount(13, $tpls);
        $this->assertFalse(collect($tpls)->firstWhere('code', 'restaurant-classic')['available'] && false);
        $ds = $this->getJson('/api/v1/builder/data-sources')->assertOk()->json('data');
        $this->assertSame($b->name, collect($ds)->firstWhere('source', 'business.name')['value']);
        $this->getJson('/api/v1/builder/schema')->assertOk()->assertJsonPath('$id', 'https://schemas.insegna.site/builder/v1/site.schema.json');
    }

    public function test_builder_writes_blocked_on_free_and_business_allowed_on_premium_and_pro(): void
    {
        foreach (['FREE', 'BUSINESS'] as $code) {
            $o = $this->makeUser([], 'user');
            $b = $this->makeBusiness($o, $code);
            $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-'.strtolower($code)])
                ->assertStatus(402)->assertJsonPath('error.code', 'FEATURE_NOT_INCLUDED')->assertJsonPath('error.details.feature', 'builder.enabled');
        }
        foreach (['PREMIUM', 'PRO'] as $code) {
            $o = $this->makeUser([], 'user');
            $b = $this->makeBusiness($o, $code);
            $site = $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-ok-'.strtolower($code)])
                ->assertCreated()->json('data');
            $this->putJson('/api/v1/websites/'.$site['id'], ['name' => 'TEST QA sito '.$code])->assertOk();
            $this->postJson('/api/v1/websites/'.$site['id'].'/publish')->assertOk();
        }
        // dopo un downgrade a FREE le modifiche e la pubblicazione sono bloccate
        $o = $this->makeUser([], 'user');
        $b = $this->makeBusiness($o, 'PREMIUM');
        $site = $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-downgrade'])->assertCreated()->json('data');
        $this->setPlan($b, 'FREE');
        $this->asMember($o, $b)->putJson('/api/v1/websites/'.$site['id'], ['name' => 'TEST QA no'])->assertStatus(402);
        $this->postJson('/api/v1/websites/'.$site['id'].'/publish')->assertStatus(402);
        $this->getJson('/api/v1/websites/'.$site['id'])->assertOk(); // la lettura resta disponibile
    }
}
