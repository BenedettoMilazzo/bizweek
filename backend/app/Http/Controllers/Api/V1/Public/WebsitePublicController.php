<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Services\Builder\PreviewService;
use App\Services\Builder\PublicSiteService;
use App\Services\Builder\WebsiteService;
use App\Services\Domains\DomainService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** API pubbliche dei siti: payload del renderer (sito pubblicato o anteprima), risoluzione host, moduli, ask di Caddy. */
class WebsitePublicController extends Controller
{
    public function __construct(private PublicSiteService $public, private PreviewService $preview, private WebsiteService $sites, private DomainService $domains) {}

    public function show(string $slug)
    {
        $site = $this->public->live($slug) ?? throw ApiException::notFound('Sito');
        $snap = $this->public->snapshot($site);
        return ApiResponse::ok($this->public->payload($site, $snap['doc'], $snap['version']->version_number));
    }

    public function resolve(Request $r)
    {
        $r->validate(['host' => 'required|string|max:253']);
        $res = $this->public->resolveHost($r->query('host')) ?? throw ApiException::notFound('Sito');
        $snap = $this->public->snapshot($res['website']);
        return ApiResponse::ok($this->public->payload($res['website'], $snap['doc'], $snap['version']->version_number) + ['redirect' => $res['redirect']]);
    }

    public function submit(Request $r, string $slug, string $componentId)
    {
        $r->validate(['fields' => 'required|array', 'fields.*' => 'nullable', 'privacy_accepted' => 'sometimes|accepted', 'captcha_token' => 'sometimes|nullable|string|max:2000']);
        $site = $this->public->live($slug) ?? throw ApiException::notFound('Sito');
        $this->public->submitForm($site, $componentId, $r->input('fields'), $r);
        return ApiResponse::ok(['message' => 'Messaggio inviato'], 202);
    }

    public function preview(string $token)
    {
        $site = $this->preview->website($token) ?? throw new ApiException('NOT_FOUND', 'Anteprima scaduta o non valida', 404);
        return ApiResponse::ok($this->public->payload($site, $this->sites->assemble($site, 'draft'), null));
    }

    /** Caddy on_demand_tls ask: 200 se il certificato puo' essere emesso, 404 altrimenti. */
    public function ask(Request $r)
    {
        $host = (string) $r->query('domain', '');
        return $host !== '' && $this->domains->allowCertificate($host) ? response('ok', 200) : response('no', 404);
    }
}
