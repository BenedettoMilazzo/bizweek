<?php

namespace Tests\Unit;

use App\Services\Builder\BuilderSchemaService;
use App\Services\Builder\Doc;
use App\Services\Builder\SiteRenderer;
use App\Services\Builder\TemplateLibrary;
use Tests\TestCase;

class BuilderTest extends TestCase
{
    protected bool $seed = false;

    private function doc(array $sections): array
    {
        return ['schemaVersion' => 1, 'website' => ['uuid' => '6f1c2a9e-4b7d-4c1e-9a55-1f2e3d4c5b6a', 'businessRef' => '6f1c2a9e-4b7d-4c1e-9a55-1f2e3d4c5b6b'],
            'theme' => \App\Services\Builder\WebsiteService::DEFAULT_THEME, 'settings' => [],
            'pages' => [['id' => 'n_home000001', 'slug' => '/', 'title' => 'Home', 'type' => 'home', 'sections' => $sections]]];
    }

    private function biz(): array
    {
        return ['name' => 'TEST QA <b>Bar</b>', 'short_description' => 'x', 'description' => null, 'legal_name' => null, 'vat_number' => null, 'logo' => null, 'cover' => null,
            'rating_avg' => null, 'reviews_count' => 0, 'primary_category' => null, 'contacts' => ['phone' => null, 'mobile' => null, 'whatsapp' => null, 'email' => null, 'website' => null],
            'primary_location' => null, 'plan_features' => ['branding_remove' => false], 'json_ld' => null, 'hours' => [], 'gallery' => [], 'services' => [], 'products' => [], 'reviews' => [], 'locations' => []];
    }

    public function test_objectify_keeps_empty_objects(): void
    {
        $this->assertSame('{"props":{},"children":[]}', json_encode(Doc::objectify(['props' => [], 'children' => []])));
    }

    public function test_reid_keeps_references_consistent(): void
    {
        $s = Doc::reId(['pages' => [['id' => 'n_aaaaaa01', 'sections' => [['id' => 'n_bbbbbb01', 'props' => ['link' => ['kind' => 'page', 'pageId' => 'n_aaaaaa01']]]]]]]);
        $this->assertNotSame('n_aaaaaa01', $s['pages'][0]['id']);
        $this->assertSame($s['pages'][0]['id'], $s['pages'][0]['sections'][0]['props']['link']['pageId']);
    }

    public function test_all_templates_are_valid(): void
    {
        $schema = app(BuilderSchemaService::class);
        foreach (array_keys(TemplateLibrary::SECTORS) as $code) {
            $t = app(TemplateLibrary::class)->build($code);
            $doc = $this->doc([]);
            $doc['pages'] = Doc::toArray($t['pages']);
            $doc['theme'] = $t['theme'];
            $this->assertSame([], $schema->errors($doc), $code);
        }
    }

    public function test_renderer_escapes_text_and_rejects_unsafe_links(): void
    {
        $schema = app(BuilderSchemaService::class);
        $doc = $this->doc([['id' => 'n_s0000001', 'type' => 'section', 'props' => [], 'children' => [
            ['id' => 'n_h0000001', 'type' => 'heading', 'props' => ['text' => '<script>alert(1)</script>', 'level' => 'h1']],
        ]]]);
        $this->assertSame([], $schema->errors($doc));
        $out = app(SiteRenderer::class)->render($doc, $this->biz(), '/');
        $this->assertSame(200, $out['status']);
        $this->assertStringNotContainsString('<script>alert(1)', $out['html']);
        $this->assertStringContainsString('&lt;script&gt;', $out['html']);
        $this->assertStringContainsString('Creato con Insegna', $out['html']);

        $bad = $this->doc([['id' => 'n_s0000001', 'type' => 'button', 'props' => ['label' => 'x', 'link' => ['kind' => 'url', 'url' => 'javascript:alert(1)']]]]);
        $this->assertNotEmpty($schema->errors($bad));
    }
}
