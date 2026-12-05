<?php

namespace App\Http\Controllers\Api\V1\Business;

use App\Http\Controllers\Controller;
use App\Services\Business\BusinessService;
use App\Services\Business\TeamService;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Request;

/** Attivita' dell'utente: elenco, registrazione di una nuova attivita', team. */
class BusinessesController extends Controller
{
    public function __construct(private BusinessService $businesses, private TeamService $team) {}

    public function index(Request $request)
    {
        return ApiResponse::ok($request->user()->businesses()->get(['businesses.id', 'uuid', 'name', 'slug', 'status', 'rating_avg', 'reviews_count'])
            ->map(fn ($b) => $b->only(['id', 'uuid', 'name', 'slug', 'status', 'rating_avg', 'reviews_count'])));
    }

    public function onboardingShell(Request $request)
    {
        $b = $this->businesses->createOnboardingShell($request->user());
        return ApiResponse::ok(['id' => $b->id, 'uuid' => $b->uuid, 'name' => $b->name, 'slug' => $b->slug, 'status' => $b->status]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|min:2|max:191',
            'short_description' => 'nullable|string|max:300',
            'vat_number' => ['nullable', 'regex:/^(IT)?\d{11}$/'],
            'category_id' => 'required|integer|exists:categories,id',
            'secondary_category_ids' => 'nullable|array|max:4',
            'secondary_category_ids.*' => 'integer|exists:categories,id',
            'location.address_line' => 'required|string|max:191',
            'location.street_number' => 'nullable|string|max:20',
            'location.municipality_id' => 'required|integer|exists:municipalities,id',
            'location.postal_code' => 'required|digits:5',
            'location.latitude' => 'nullable|numeric|between:35,48',
            'location.longitude' => 'nullable|numeric|between:6,19',
            'contacts.phone' => 'nullable|string|max:30',
            'contacts.email' => 'nullable|email|max:191',
            'contacts.website' => 'nullable|url:http,https|max:191',
            'online_sales' => 'sometimes|boolean',
            'catalog_kind' => 'nullable|in:products,services',
        ]);
        if (app(\App\Services\Settings\SettingsService::class)->bool('auth.email_verification_required') && ! $request->user()->hasVerifiedEmail()) {
            throw new \App\Exceptions\ApiException('EMAIL_NOT_VERIFIED', 'Verifica il tuo indirizzo email prima di creare un\'attivita\'', 403);
        }
        $b = $this->businesses->register($request->user(), $data);
        return ApiResponse::created(['id' => $b->id, 'uuid' => $b->uuid, 'name' => $b->name, 'slug' => $b->slug, 'status' => $b->status]);
    }

    public function show(TenantContext $ctx)
    {
        return ApiResponse::ok($this->businesses->profile($ctx->business()));
    }

    public function submit(TenantContext $ctx)
    {
        $b = $this->businesses->submit($ctx->business());
        return ApiResponse::ok(['status' => $b->status]);
    }

    public function unpublish(TenantContext $ctx)
    {
        return ApiResponse::ok(['status' => $this->businesses->unpublish($ctx->business())->status]);
    }

    public function revisions(TenantContext $ctx)
    {
        return ApiResponse::paginated(\App\Models\BusinessRevision::where('business_id', $ctx->id())->latest('id')->paginate(30));
    }

    public function members(TenantContext $ctx)
    {
        return ApiResponse::ok($this->team->members($ctx->business()));
    }

    public function invite(Request $request, TenantContext $ctx)
    {
        $data = $request->validate(['email' => 'required|email|max:191', 'role' => 'required|in:business_editor']);
        return ApiResponse::created($this->team->invite($ctx->business(), $data['email'], $data['role'], $request->user()));
    }

    public function updateMember(Request $request, TenantContext $ctx, int $userId)
    {
        $data = $request->validate(['grant' => 'array', 'grant.*' => 'string', 'deny' => 'array', 'deny.*' => 'string']);
        return ApiResponse::ok($this->team->updatePermissions($ctx->business(), $userId, $data));
    }

    public function removeMember(TenantContext $ctx, int $userId)
    {
        $this->team->remove($ctx->business(), $userId);
        return ApiResponse::ok(null);
    }

    public function acceptInvitation(Request $request, string $token)
    {
        return ApiResponse::ok($this->team->accept($token, $request->user()));
    }
}
