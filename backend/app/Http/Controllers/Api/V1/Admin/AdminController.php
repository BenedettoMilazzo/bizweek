<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Municipality;
use App\Models\Business;
use App\Models\Permission;
use App\Models\Province;
use App\Models\Region;
use App\Models\Role;
use App\Models\Feature;
use App\Services\Admin\AdminCrudService;
use App\Services\Admin\AdminService;
use App\Services\Business\CatalogService;
use App\Services\Business\MediaService;
use App\Support\ApiResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;

/** Backoffice /admin/* (ruoli super_admin, admin). Le operazioni sensibili sono riservate al super_admin nelle rotte. */
class AdminController extends Controller
{
    public function __construct(private AdminService $admin, private AdminCrudService $crud, private CatalogService $catalog, private MediaService $media) {}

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
            'founded_year' => 'sometimes|nullable|integer|min:1800|max:'.date('Y'),
            'legal_name' => 'sometimes|nullable|string|max:191', 'vat_number' => 'sometimes|nullable|string|max:20',
            'tax_code' => 'sometimes|nullable|string|max:20', 'rea_number' => 'sometimes|nullable|string|max:30',
            'sdi_code' => 'sometimes|nullable|string|max:7', 'pec_email' => 'sometimes|nullable|email|max:191',
            'logo_media_id' => 'sometimes|nullable|integer', 'cover_media_id' => 'sometimes|nullable|integer',
            'seo_title' => 'sometimes|nullable|string|max:70', 'seo_description' => 'sometimes|nullable|string|max:170', 'seo_noindex' => 'sometimes|boolean',
            'og_title' => 'sometimes|nullable|string|max:120', 'og_description' => 'sometimes|nullable|string|max:300',
            'twitter_title' => 'sometimes|nullable|string|max:120', 'twitter_description' => 'sometimes|nullable|string|max:300',
            'slug' => 'sometimes|string|max:191', 'keywords' => 'sometimes|array|max:30', 'keywords.*' => 'string|max:80',
            'settings' => 'sometimes|array',
            'settings.google_place_id' => 'sometimes|nullable|string|max:255',
            'settings.owner_name' => 'sometimes|nullable|string|max:191',
            'settings.messaging' => 'sometimes|nullable|array',
            'settings.bookings' => 'sometimes|nullable|array',
            'settings.ecommerce' => 'sometimes|nullable|array',
            'settings.payments' => 'sometimes|nullable|array',
            'owner_user_id' => 'sometimes|nullable|integer|exists:users,id',
            'primary_id' => 'sometimes|nullable|integer|exists:categories,id',
            'secondary_ids' => 'sometimes|array|max:4',
            'secondary_ids.*' => 'integer|exists:categories,id',
            'tags' => 'sometimes|array|max:20',
            'tags.*' => 'string|max:100',
            'contacts' => 'sometimes|array',
        ]);
        $this->admin->updateBusiness($id, $data, $r->user());
        return ApiResponse::ok($this->admin->business($id));
    }

    public function businessMediaUpload(Request $r, int $id)
    {
        $b = Business::withTrashed()->findOrFail($id);
        $data = $r->validate([
            'file' => 'required|file|image|mimes:jpg,jpeg,png,webp|max:8192',
            'collection' => 'required|in:logo,cover,gallery,product,service',
            'alt_text' => 'nullable|string|max:191',
        ]);
        $media = $this->media->upload($b, $r->file('file'), $data['collection'], $data['alt_text'] ?? null, $r->user()->id, bypassLimit: true);
        $b = $b->fresh();

        return ApiResponse::created([
            'media' => $media,
            'logo_media_id' => $b->logo_media_id,
            'cover_media_id' => $b->cover_media_id,
            'logo_url' => $b->logo?->url,
            'cover_url' => $b->cover?->url,
        ]);
    }

    public function businessMessages(Request $r, int $id)
    {
        Business::withTrashed()->findOrFail($id);
        $q = DB::table('business_messages')->where('business_id', $id)->orderByDesc('id');
        if ($r->filled('status')) { $q->where('status', $r->query('status')); }
        return ApiResponse::paginated($q->paginate(min(100, (int) $r->query('per_page', 25))));
    }

    public function updateBusinessMessage(Request $r, int $id, int $messageId)
    {
        Business::withTrashed()->findOrFail($id);
        $data = $r->validate(['status' => 'required|in:new,read,archived,spam']);
        $updated = DB::table('business_messages')->where('business_id', $id)->where('id', $messageId)->update(['status' => $data['status'], 'updated_at' => now()]);
        abort_unless($updated, 404);
        return ApiResponse::ok(DB::table('business_messages')->where('id', $messageId)->first());
    }

    public function businessProducts(Request $r, int $id)
    {
        $b = Business::withTrashed()->findOrFail($id);
        return ApiResponse::ok($this->catalog->list($b, 'products'));
    }

    public function storeBusinessProduct(Request $r, int $id)
    {
        $b = Business::withTrashed()->findOrFail($id);
        return ApiResponse::created($this->catalog->create($b, 'products', $this->productRules($r), bypassPlanGates: true));
    }

    public function updateBusinessProduct(Request $r, int $id, int $productId)
    {
        $b = Business::withTrashed()->findOrFail($id);
        return ApiResponse::ok($this->catalog->update($b, 'products', $productId, $this->productRules($r, true)));
    }

    public function destroyBusinessProduct(int $id, int $productId)
    {
        $b = Business::withTrashed()->findOrFail($id);
        $this->catalog->delete($b, 'products', $productId);
        return ApiResponse::ok(['deleted' => true]);
    }

    public function importBusinessProducts(Request $r, int $id)
    {
        $b = Business::withTrashed()->findOrFail($id);
        $data = $r->validate([
            'items' => 'required|array|min:1|max:500',
            'items.*.name' => 'nullable|string|max:150',
            'items.*.sku' => 'nullable|string|max:64',
            'items.*.description' => 'nullable|string|max:3000',
            'items.*.price' => 'nullable|numeric|min:0|max:9999999',
            'items.*.sale_price' => 'nullable|numeric|min:0',
            'items.*.brand' => 'nullable|string|max:100',
            'items.*.availability' => 'nullable|string|max:40',
            'items.*.is_active' => 'nullable',
        ]);

        return ApiResponse::ok($this->catalog->importProducts($b, $data['items'], bypassPlanGates: true));
    }

    private function productRules(Request $r, bool $partial = false): array
    {
        return $r->validate([
            'name' => ($partial ? 'sometimes|' : '').'required|string|max:150', 'description' => 'nullable|string|max:3000', 'is_active' => 'boolean', 'media_id' => 'nullable|integer',
            'sku' => 'nullable|string|max:64', 'price' => 'nullable|numeric|min:0|max:9999999', 'sale_price' => 'nullable|numeric|min:0',
            'availability' => 'nullable|in:in_stock,out_of_stock,on_request,preorder', 'brand' => 'nullable|string|max:100',
        ]);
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

    public function destroyBusiness(int $id, Request $r)
    {
        $this->admin->deleteBusiness($id, $r->user());
        return ApiResponse::ok(['deleted' => true]);
    }

    public function bulkDeleteBusinesses(Request $r)
    {
        $data = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer']);
        return ApiResponse::ok($this->admin->bulkDeleteBusinesses($data['ids'], $r->user()));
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

    public function uploadBannerImage(Request $r, int $itemId)
    {
        $data = $r->validate(['file' => 'required|file|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $banner = \App\Models\Banner::findOrFail($itemId);
        $ext = strtolower($data['file']->getClientOriginalExtension() ?: 'jpg');
        $path = $data['file']->storeAs('banners/'.$banner->id, 'image.'.$ext, 'public');
        if ($banner->image_path && str_starts_with((string) $banner->image_path, 'banners/')) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($banner->image_path);
        }
        $banner->image_path = $path;
        $banner->save();

        return ApiResponse::ok([
            'id' => $banner->id,
            'image_path' => $banner->image_path,
            'image_url' => \Illuminate\Support\Facades\Storage::disk('public')->url($banner->image_path),
        ]);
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

    public function detachUserBusiness(Request $r, int $userId, int $businessId)
    {
        $this->admin->detachUserBusiness($userId, $businessId, $r->user());

        return ApiResponse::ok($this->admin->user($userId));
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

    public function storeFeature(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:150',
            'type' => 'required|in:boolean,limit,enum',
            'code' => ['nullable', 'string', 'max:64', 'regex:/^[a-z][a-z0-9_.]*$/', 'unique:features,code'],
            'group_name' => 'nullable|string|max:64',
            'description' => 'nullable|string|max:255',
            'options' => 'nullable',
            'sort_order' => 'nullable|integer|min:0|max:9999',
        ]);

        return ApiResponse::created($this->admin->createFeature($data));
    }

    public function updatePlan(Request $r, int $planId)
    {
        $data = $r->validate(['name' => 'sometimes|string|max:100', 'description' => 'sometimes|nullable|string|max:500', 'trial_days' => 'sometimes|integer|min:0|max:90',
            'is_public' => 'sometimes|boolean', 'is_active' => 'sometimes|boolean', 'highlight_label' => 'sometimes|nullable|string|max:50', 'sort_order' => 'sometimes|integer',
            'prices' => 'sometimes|array', 'prices.*.interval' => 'required|in:month,year', 'prices.*.amount_cents' => 'required|integer|min:0', 'prices.*.gateway_price_id' => 'nullable|string|max:191']);
        return ApiResponse::ok($this->admin->updatePlan($planId, $data));
    }

    public function updatePlanFeatures(Request $r, int $planId)
    {
        $data = $r->validate([
            'items' => 'present|array',
            'items.*.feature' => 'required|string|exists:features,code',
            'items.*.value' => 'present',
            'items.*.name' => 'nullable|string|max:150',
        ]);
        return ApiResponse::ok($this->admin->updatePlanFeatures($planId, $data['items']));
    }

    // abbonamenti, pagamenti, fatture
    public function subscriptions(Request $r) { return ApiResponse::paginated($this->admin->subscriptions($r->query())); }

    public function updateSubscription(Request $r, int $subscriptionId)
    {
        $data = $r->validate([
            'business_id' => 'required|integer|exists:businesses,id',
            'user_id' => ($subscriptionId <= 0 ? 'required' : 'nullable').'|integer|exists:users,id',
            'plan_code' => 'required|exists:subscription_plans,code',
            'until' => 'nullable|date',
            'interval' => 'nullable|in:month,year',
            'activated_at' => 'nullable|date',
            'status' => 'nullable|in:active,trialing,past_due,canceled,expired,incomplete',
            'payment_method' => 'nullable|string|max:40',
            'gateway' => 'nullable|string|max:40',
            'cancel_at_period_end' => 'nullable|boolean',
        ]);
        if ($subscriptionId <= 0) {
            return ApiResponse::ok($this->admin->assignPlan(
                (int) $data['business_id'],
                $data['plan_code'],
                $data['until'] ?? null,
                $r->user(),
                $data['payment_method'] ?? $data['gateway'] ?? 'manual',
                $data['status'] ?? 'active',
                $data['interval'] ?? 'month',
                $data['activated_at'] ?? null,
                isset($data['user_id']) ? (int) $data['user_id'] : null,
            ));
        }
        return ApiResponse::ok($this->admin->updateSubscription($subscriptionId, $data, $r->user()));
    }

    public function cancelSubscription(Request $r, int $subscriptionId)
    {
        $data = $r->validate(['reason' => 'nullable|string|max:255']);
        return ApiResponse::ok($this->admin->cancelSubscription($subscriptionId, $data['reason'] ?? null, $r->user()));
    }

    public function cancelSubscriptionAtPeriodEnd(Request $r, int $subscriptionId)
    {
        $data = $r->validate(['cancel_at_period_end' => 'required|boolean']);
        return ApiResponse::ok($this->admin->setCancelAtPeriodEnd($subscriptionId, (bool) $data['cancel_at_period_end'], $r->user()));
    }

    public function destroySubscription(int $subscriptionId, Request $r)
    {
        $this->admin->deleteSubscription($subscriptionId, $r->user());
        return ApiResponse::ok(['deleted' => true]);
    }

    public function bulkDeleteSubscriptions(Request $r)
    {
        $data = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer']);
        return ApiResponse::ok($this->admin->bulkDeleteSubscriptions($data['ids'], $r->user()));
    }

    public function subscriptionInvoicePdf(int $subscriptionId)
    {
        $pdf = $this->admin->subscriptionInvoicePdf($subscriptionId);
        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="fattura-abbonamento-'.$subscriptionId.'.pdf"',
        ]);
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
