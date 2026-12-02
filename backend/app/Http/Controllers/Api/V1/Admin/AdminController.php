<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Municipality;
use App\Models\Permission;
use App\Models\Province;
use App\Models\Region;
use App\Models\Role;
use App\Models\Feature;
use App\Services\Admin\AdminCrudService;
use App\Services\Admin\AdminService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** Backoffice /admin/* (ruoli super_admin, admin). Le operazioni sensibili sono riservate al super_admin nelle rotte. */
class AdminController extends Controller
{
    public function __construct(private AdminService $admin, private AdminCrudService $crud) {}

    public function dashboard()
    {
        return ApiResponse::ok($this->admin->dashboard());
    }

    public function analytics(Request $r)
    {
        $days = (int) $r->query('days', 30);

        return ApiResponse::ok($this->admin->platformAnalytics($days));
    }

    public function resetAnalytics(Request $r)
    {
        return ApiResponse::ok($this->admin->resetAnalytics($r->user()));
    }

    // attivita'
    public function businesses(Request $r) { return ApiResponse::paginated($this->admin->businesses($r->query())); }
    public function business(int $id) { return ApiResponse::ok($this->admin->business($id)); }

    public function updateBusiness(Request $r, int $id)
    {
        $data = $r->validate(['name' => 'sometimes|string|max:191', 'short_description' => 'sometimes|nullable|string|max:300', 'description' => 'sometimes|nullable|string|max:20000',
            'seo_title' => 'sometimes|nullable|string|max:70', 'seo_description' => 'sometimes|nullable|string|max:170', 'seo_noindex' => 'sometimes|boolean']);
        return ApiResponse::ok($this->admin->updateBusiness($id, $data, $r->user()));
    }

    public function businessAction(Request $r, int $id, string $action)
    {
        $data = $r->validate(['reason' => 'nullable|string|max:255']);
        return ApiResponse::ok($this->admin->setStatus($id, $action, $data['reason'] ?? null, $r->user()));
    }

    public function bulk(Request $r)
    {
        $data = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer', 'action' => 'required|in:suspend,activate,publish,reject,verify', 'reason' => 'nullable|string|max:255']);
        return ApiResponse::ok(['updated' => $this->admin->bulk($data['ids'], $data['action'], $data['reason'] ?? null, $r->user())]);
    }

    public function featureOverrides(Request $r, int $id)
    {
        $data = $r->validate(['items' => 'required|array', 'items.*.feature' => 'required|string|exists:features,code', 'items.*.value' => 'nullable',
            'items.*.reason' => 'nullable|string|max:255', 'items.*.expires_at' => 'nullable|date|after:now', 'items.*.remove' => 'sometimes|boolean']);
        return ApiResponse::ok($this->admin->featureOverrides($id, $data['items'], $r->user()));
    }

    // CRUD anagrafiche
    public function crudIndex(Request $r, string $resource) { return ApiResponse::paginated($this->crud->list($resource, $r->query())); }
    public function crudStore(Request $r, string $resource) { return ApiResponse::created($this->crud->save($resource, $r->all(), null, $r->user()->id)); }
    public function crudShow(string $resource, int $itemId) { return ApiResponse::ok($this->crud->find($resource, $itemId)); }
    public function crudUpdate(Request $r, string $resource, int $itemId) { return ApiResponse::ok($this->crud->save($resource, $r->all(), $itemId, $r->user()->id)); }
    public function crudDestroy(string $resource, int $itemId) { $this->crud->delete($resource, $itemId); return ApiResponse::ok(['deleted' => true]); }

    public function reorderCategories(Request $r)
    {
        $this->crud->reorderCategories($r->validate(['ids' => 'required|array', 'ids.*' => 'integer'])['ids']);
        return ApiResponse::ok(['reordered' => true]);
    }

    public function uploadCategoryImage(Request $r, int $itemId)
    {
        $data = $r->validate(['file' => 'required|file|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $cat = \App\Models\Category::findOrFail($itemId);
        $ext = strtolower($data['file']->getClientOriginalExtension() ?: 'jpg');
        $path = $data['file']->storeAs('categories/'.$cat->id, 'cover.'.$ext, 'public');
        if ($cat->image_path && $cat->image_path !== $path && str_starts_with((string) $cat->image_path, 'categories/')) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($cat->image_path);
        }
        $cat->image_path = $path;
        $cat->save();
        \Illuminate\Support\Facades\Cache::forget('categories:tree');
        \Illuminate\Support\Facades\Cache::forget('public:home');

        return ApiResponse::ok([
            'id' => $cat->id,
            'image_path' => $cat->image_path,
            'image_url' => $cat->image_url,
        ]);
    }

    public function deleteCategoryImage(int $itemId)
    {
        $cat = \App\Models\Category::findOrFail($itemId);
        if ($cat->image_path && str_starts_with((string) $cat->image_path, 'categories/')) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($cat->image_path);
        }
        $cat->image_path = null;
        $cat->save();
        \Illuminate\Support\Facades\Cache::forget('categories:tree');
        \Illuminate\Support\Facades\Cache::forget('public:home');

        return ApiResponse::ok(['id' => $cat->id, 'image_path' => null, 'image_url' => null]);
    }

    // localita' (sola lettura + correzioni puntuali dei comuni)
    public function regions() { return ApiResponse::ok(Region::orderBy('name')->get()); }
    public function provinces(Request $r) { return ApiResponse::ok(Province::when($r->query('region_id'), fn ($q, $v) => $q->where('region_id', $v))->orderBy('name')->get()); }

    public function municipalities(Request $r)
    {
        $q = Municipality::with('province:id,name,abbreviation')->orderBy('name');
        if ($r->filled('province_id')) { $q->where('province_id', $r->query('province_id')); }
        if ($r->filled('q')) { $q->where('name', 'like', $r->query('q').'%'); }
        return ApiResponse::paginated($q->paginate(min(200, (int) $r->query('per_page', 50))));
    }

    public function updateMunicipality(Request $r, int $itemId)
    {
        $data = $r->validate(['latitude' => 'sometimes|nullable|numeric|between:35,48', 'longitude' => 'sometimes|nullable|numeric|between:6,19', 'population' => 'sometimes|nullable|integer|min:0']);
        $m = Municipality::findOrFail($itemId);
        $m->update($data);
        return ApiResponse::ok($m->fresh());
    }

    public function importLocations()
    {
        \Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => \Database\Seeders\GeoSeeder::class, '--force' => true]);
        return ApiResponse::ok(['imported' => true, 'municipalities' => Municipality::count()]);
    }

    // utenti, ruoli
    public function users(Request $r) { return ApiResponse::paginated($this->admin->users($r->query())); }
    public function user(int $userId) { return ApiResponse::ok($this->admin->user($userId)); }

    public function updateUser(Request $r, int $userId)
    {
        $data = $r->validate([
            'first_name' => 'sometimes|string|max:100',
            'last_name' => 'sometimes|string|max:100',
            'email' => 'sometimes|email|max:191|unique:users,email,'.$userId,
            'phone' => 'sometimes|nullable|string|max:30',
            'mobile' => 'sometimes|nullable|string|max:30',
            'pec' => 'sometimes|nullable|email|max:191',
            'password' => 'sometimes|nullable|string|min:8|max:100',
            'status' => 'sometimes|in:active,suspended,pending',
            'platform_roles' => 'sometimes|array|max:1',
            'platform_roles.*' => 'string|in:admin,user,editor,customer|exists:roles,name',
        ]);

        return ApiResponse::ok($this->admin->updateUser($userId, $data, $r->user()));
    }

    public function uploadUserAvatar(Request $r, int $userId)
    {
        $r->validate(['file' => 'required|image|max:5120']);
        $user = \App\Models\User::findOrFail($userId);
        $path = $r->file('file')->store('avatars', 'public');
        if ($user->avatar_path) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($user->avatar_path);
        }
        $user->update(['avatar_path' => $path]);

        return ApiResponse::ok([
            'avatar_path' => $path,
            'avatar_url' => \Illuminate\Support\Facades\Storage::disk('public')->url($path),
        ]);
    }

    public function deleteUserAvatar(int $userId)
    {
        $user = \App\Models\User::findOrFail($userId);
        if ($user->avatar_path) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($user->avatar_path);
            $user->update(['avatar_path' => null]);
        }

        return ApiResponse::ok(['avatar_path' => null, 'avatar_url' => null]);
    }



    // piani
    public function plans() { return ApiResponse::ok($this->admin->plans()); }
    public function features() { return ApiResponse::ok(Feature::orderBy('sort_order')->get()); }

    public function updatePlan(Request $r, int $planId)
    {
        $data = $r->validate(['name' => 'sometimes|string|max:100', 'description' => 'sometimes|nullable|string|max:500', 'trial_days' => 'sometimes|integer|min:0|max:90',
            'is_public' => 'sometimes|boolean', 'is_active' => 'sometimes|boolean', 'highlight_label' => 'sometimes|nullable|string|max:50', 'sort_order' => 'sometimes|integer',
            'prices' => 'sometimes|array', 'prices.*.interval' => 'required|in:month,year', 'prices.*.amount_cents' => 'required|integer|min:0', 'prices.*.gateway_price_id' => 'nullable|string|max:191']);
        return ApiResponse::ok($this->admin->updatePlan($planId, $data));
    }

    public function updatePlanFeatures(Request $r, int $planId)
    {
        $data = $r->validate(['items' => 'required|array', 'items.*.feature' => 'required|string|exists:features,code', 'items.*.value' => 'present']);
        return ApiResponse::ok($this->admin->updatePlanFeatures($planId, $data['items']));
    }

    // abbonamenti, pagamenti, fatture
    public function subscriptions(Request $r) { return ApiResponse::paginated($this->admin->subscriptions($r->query())); }

    public function updateSubscription(Request $r, int $subscriptionId)
    {
        $data = $r->validate(['business_id' => 'required|integer|exists:businesses,id', 'plan_code' => 'required|exists:subscription_plans,code', 'until' => 'nullable|date|after:now']);
        return ApiResponse::ok($this->admin->assignPlan($data['business_id'], $data['plan_code'], $data['until'] ?? null, $r->user()));
    }

    public function payments(Request $r) { return ApiResponse::paginated($this->admin->payments($r->query())); }

    public function refund(Request $r, int $paymentId)
    {
        $data = $r->validate(['amount_cents' => 'nullable|integer|min:1']);
        return ApiResponse::ok($this->admin->refund($paymentId, $data['amount_cents'] ?? null, $r->user()));
    }

    public function invoices(Request $r) { return ApiResponse::paginated($this->admin->invoices($r->query())); }

    // moderazione
    public function reviews(Request $r) { return ApiResponse::paginated($this->admin->reviewsList($r->query())); }

    public function moderateReview(Request $r, int $reviewId)
    {
        $data = $r->validate(['status' => 'required|in:approved,rejected,hidden', 'note' => 'nullable|string|max:255']);
        return ApiResponse::ok($this->admin->moderateReview($reviewId, $data['status'], $data['note'] ?? null, $r->user()));
    }

    public function reports(Request $r) { return ApiResponse::paginated($this->admin->reports($r->query())); }

    public function updateReport(Request $r, int $reportId)
    {
        $data = $r->validate(['status' => 'required|in:open,in_review,resolved,dismissed', 'resolution_note' => 'nullable|string|max:255']);
        return ApiResponse::ok($this->admin->updateReport($reportId, $data, $r->user()));
    }

    public function websites(Request $r) { return ApiResponse::paginated($this->admin->websites($r->query())); }

    public function suspendWebsite(Request $r, int $websiteId)
    {
        $data = $r->validate(['suspend' => 'sometimes|boolean', 'reason' => 'nullable|string|max:255']);
        return ApiResponse::ok($this->admin->suspendWebsite($websiteId, $data['suspend'] ?? true, $data['reason'] ?? null));
    }

    public function searchLogs(Request $r) { return ApiResponse::paginated($this->admin->searchLogs($r->query())); }
    public function auditLogs(Request $r) { return ApiResponse::paginated($this->admin->auditLogs($r->query())); }

}
