<?php

namespace App\Http\Controllers\Api\V1\Builder;

use App\Http\Controllers\Controller;
use App\Models\WebsiteTemplate;
use App\Services\Builder\BuilderSchemaService;
use App\Services\Builder\Doc;
use App\Services\Builder\SectionPresetLibrary;
use App\Services\Builder\WebsiteService;
use App\Services\Business\BusinessReadModel;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use App\Exceptions\ApiException;

/** Metadati del builder: catalogo componenti, JSON Schema, template, sorgenti dati per i binding. */
class BuilderMetaController extends Controller
{
    public const DATA_SOURCES = [
        'business.name' => 'Nome attivita\'', 'business.shortDescription' => 'Descrizione breve', 'business.description' => 'Descrizione completa',
        'business.legalName' => 'Ragione sociale', 'business.vatNumber' => 'Partita IVA', 'business.logo' => 'Logo', 'business.cover' => 'Immagine di copertina',
        'business.rating' => 'Valutazione media', 'business.reviewsCount' => 'Numero recensioni', 'business.primaryCategory' => 'Categoria principale',
        'contacts.phone' => 'Telefono', 'contacts.mobile' => 'Cellulare', 'contacts.whatsapp' => 'WhatsApp', 'contacts.email' => 'Email', 'contacts.website' => 'Sito web',
        'location.primary.address' => 'Indirizzo sede principale', 'location.primary.city' => 'Citta\' sede principale', 'location.primary.geo' => 'Coordinate sede principale',
    ];

    public function __construct(
        private BuilderSchemaService $schema,
        private WebsiteService $sites,
        private TenantContext $ctx,
        private BusinessReadModel $readModel,
        private SectionPresetLibrary $presets,
    ) {}

    public function components()
    {
        return ApiResponse::ok($this->schema->components());
    }

    public function sectionPresets()
    {
        return ApiResponse::ok($this->presets->catalog());
    }

    public function sectionPreset(string $id)
    {
        $built = $this->presets->build($id);
        if (! $built) {
            throw ApiException::notFound('Sezione');
        }

        return ApiResponse::ok(Doc::objectify($built));
    }

    public function schema()
    {
        return response()->json($this->schema->schema(), 200, ['Content-Type' => 'application/schema+json']);
    }

    public function templates()
    {
        return ApiResponse::ok($this->sites->templatesFor($this->ctx->business()));
    }

    public function template(string $code)
    {
        $t = WebsiteTemplate::where('code', $code)->where('is_active', 1)->firstOrFail();
        return ApiResponse::ok(['code' => $t->code, 'name' => $t->name, 'sector' => $t->sector, 'description' => $t->description,
            'theme' => Doc::objectify($t->default_theme, 'theme'), 'structure' => Doc::objectify($t->structure)]);
    }

    public function dataSources()
    {
        $renderer = app(\App\Services\Builder\SiteRenderer::class)->withBusiness($this->readModel->for($this->ctx->business()));
        $out = [];
        foreach (self::DATA_SOURCES as $code => $label) {
            $v = $renderer->source($code);
            $out[] = ['source' => $code, 'label' => $label, 'value' => is_scalar($v) ? (string) $v : null, 'type' => in_array($code, ['business.logo', 'business.cover'], true) ? 'image' : 'text'];
        }
        return ApiResponse::ok($out);
    }
}
