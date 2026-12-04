<?php

namespace App\Services\Engagement;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessCoupon;
use App\Models\BusinessFollow;
use App\Models\BusinessUpdate;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Clienti che seguono le schede e aggiornamenti pubblicati dalle attivita'. */
class FollowService
{
    public function __construct(private Notifier $notify) {}

    public function findPublished(?int $id, ?string $slug): Business
    {
        $q = Business::query()->where('status', 'published')->whereNull('deleted_at');
        $b = $id ? $q->find($id) : ($slug ? $q->where('slug', $slug)->first() : null);
        if (! $b) {
            throw ApiException::notFound('Attivita\'');
        }
        return $b;
    }

    public function follow(User $u, Business $b): array
    {
        BusinessFollow::withoutGlobalScopes()->firstOrCreate(['user_id' => $u->id, 'business_id' => $b->id], ['notify' => true]);
        return $this->status($u, $b);
    }

    public function unfollow(User $u, int $businessId): void
    {
        BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->where('business_id', $businessId)->delete();
    }

    public function setNotify(User $u, int $businessId, bool $notify): void
    {
        $n = BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->where('business_id', $businessId)->update(['notify' => $notify]);
        if (! $n) {
            throw ApiException::notFound('Scheda seguita');
        }
    }

    public function status(User $u, Business $b): array
    {
        $f = BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->where('business_id', $b->id)->first();
        return ['business_id' => $b->id, 'following' => (bool) $f, 'notify' => (bool) ($f->notify ?? false), 'followers_count' => $this->followersCount($b)];
    }

    public function followersCount(Business $b): int
    {
        return BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->count();
    }

    /**
     * Clienti (customer) che seguono la scheda attivita'.
     * @return \Illuminate\Contracts\Pagination\LengthAwarePaginator
     */
    public function listFollowers(Business $b, array $p = [])
    {
        $q = BusinessFollow::withoutGlobalScopes()
            ->where('business_id', $b->id)
            ->with(['user:id,first_name,last_name,email,avatar_path,created_at'])
            ->orderByDesc('created_at');
        if (! empty($p['q'])) {
            $term = '%'.str_replace(['%', '_'], ['\\%', '\\_'], trim((string) $p['q'])).'%';
            $q->whereHas('user', function ($u) use ($term) {
                $u->where('first_name', 'like', $term)
                    ->orWhere('last_name', 'like', $term)
                    ->orWhere('email', 'like', $term)
                    ->orWhereRaw("CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) LIKE ?", [$term]);
            });
        }
        $per = min(100, max(1, (int) ($p['per_page'] ?? 25)));
        return $q->paginate($per)->through(function (BusinessFollow $f) {
            $u = $f->user;
            $name = $u ? trim(($u->first_name ?? '').' '.($u->last_name ?? '')) : '';
            return [
                'id' => $f->id,
                'user_id' => $f->user_id,
                'followed_at' => $f->created_at,
                'notify' => (bool) $f->notify,
                'name' => $name !== '' ? $name : ($u->email ?? 'Utente #'.$f->user_id),
                'first_name' => $u->first_name ?? null,
                'last_name' => $u->last_name ?? null,
                'email' => $u->email ?? null,
                'avatar_url' => $u?->avatar_url,
            ];
        });
    }

    /** Schede seguite dal cliente, con ultimo aggiornamento e coupon attivi. */
    public function listForCustomer(User $u): array
    {
        $rows = BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->orderByDesc('created_at')->get();
        if ($rows->isEmpty()) {
            return [];
        }
        $ids = $rows->pluck('business_id');
        // withTrashed: la riga follow resta anche se la scheda e' soft-deleted; la UI mostra "non piu' pubblica".
        $biz = Business::withTrashed()->with(['logo', 'primaryLocation.municipality', 'categories'])->whereIn('id', $ids)->get()->keyBy('id');
        $last = BusinessUpdate::withoutGlobalScopes()->whereIn('business_id', $ids)->whereNotNull('published_at')
            ->select('business_id', DB::raw('MAX(published_at) AS last_at'), DB::raw('COUNT(*) AS n'))->groupBy('business_id')->get()->keyBy('business_id');
        $coupons = BusinessCoupon::withoutGlobalScopes()->whereIn('business_id', $ids)->available()
            ->select('business_id', DB::raw('COUNT(*) AS n'))->groupBy('business_id')->pluck('n', 'business_id');

        return $rows->map(function ($f) use ($biz, $last, $coupons) {
            $b = $biz[$f->business_id] ?? null;
            if (! $b) {
                return null;
            }
            $cat = $b->categories->firstWhere('pivot.is_primary', 1) ?? $b->categories->first();
            $catSlug = $cat?->slug ?: 'attivita';
            return [
                'business_id' => $b->id, 'name' => $b->name, 'slug' => $b->slug, 'status' => $b->status,
                'url_path' => '/attivita/'.$catSlug.'/'.$b->slug, 'short_description' => $b->short_description,
                'logo' => $b->logo?->url, 'city' => $b->primaryLocation?->municipality?->name, 'category' => $cat?->name,
                'followed_at' => $f->created_at, 'notify' => (bool) $f->notify,
                'updates_count' => (int) ($last[$b->id]->n ?? 0), 'last_update_at' => $last[$b->id]->last_at ?? null,
                'active_coupons' => (int) ($coupons[$b->id] ?? 0),
            ];
        })->filter()->values()->all();
    }

    /** Aggiornamenti delle schede seguite (feed dell'area cliente). */
    public function feed(User $u, array $p = [])
    {
        $ids = BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->pluck('business_id');
        return BusinessUpdate::withoutGlobalScopes()->whereIn('business_id', $ids)->whereNotNull('published_at')
            ->with(['business:id,name,slug', 'coupon:id,code,title,discount_type,discount_value,ends_at,is_active,starts_at,max_redemptions,redemptions_count'])
            ->orderByDesc('published_at')->orderByDesc('id')
            ->paginate(min(50, (int) ($p['per_page'] ?? 15)));
    }

    // ---------------- lato attivita'
    public function updatesForBusiness(Business $b)
    {
        return BusinessUpdate::withoutGlobalScopes()->where('business_id', $b->id)->with('coupon:id,code,title,discount_type,discount_value,ends_at,is_active,starts_at,max_redemptions,redemptions_count')->orderByDesc('published_at')->orderByDesc('id')->limit(100)->get();
    }

    /** Pubblica un aggiornamento e notifica in-app i follower che hanno le notifiche attive. */
    public function publish(Business $b, User $by, array $data): BusinessUpdate
    {
        $u = BusinessUpdate::withoutGlobalScopes()->create([
            'business_id' => $b->id, 'user_id' => $by->id, 'type' => $data['type'] ?? 'news', 'title' => $data['title'],
            'body' => $data['body'] ?? null, 'link_url' => $data['link_url'] ?? null, 'coupon_id' => $data['coupon_id'] ?? null, 'published_at' => now(),
        ]);
        if ($b->status === 'published') {
            $followers = User::whereIn('id', BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->where('notify', 1)->select('user_id'))->get();
            $this->notify->users($followers, 'business_update', $b->name.': '.$u->title, ['path' => '/admin/cliente', 'business_slug' => $b->slug, 'update_id' => $u->id]);
        }
        return $u;
    }

    public function deleteUpdate(Business $b, int $id): void
    {
        $n = BusinessUpdate::withoutGlobalScopes()->where('business_id', $b->id)->where('id', $id)->delete();
        if (! $n) {
            throw ApiException::notFound('Aggiornamento');
        }
    }
}
