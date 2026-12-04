<?php

namespace App\Services\Admin;

use App\Exceptions\ApiException;
use App\Services\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * CRUD del backoffice per le anagrafiche semplici (categorie, attributi, tag, CMS, banner, promozioni,
 * vetrine, template, redirect del portale). Ogni risorsa dichiara modello, regole e campi ricercabili.
 * Le eliminazioni sono soft-delete dove il modello lo supporta; nessun dato collegato viene rimosso.
 */
class AdminCrudService
{
    public function __construct(private AuditLogger $audit) {}

    public function resources(): array
    {
        return [
            'categories' => ['model' => \App\Models\Category::class, 'search' => ['name', 'slug'], 'order' => ['path', 'asc'], 'rules' => fn ($id) => [
                'name' => 'required|string|max:150', 'slug' => 'nullable|string|max:170|alpha_dash|unique:categories,slug'.($id ? ','.$id : ''),
                'parent_id' => 'nullable|integer|exists:categories,id', 'icon' => 'nullable|string|max:64', 'image_path' => 'nullable|string|max:255',
                'description' => 'nullable|string|max:5000',
                'seo_title' => 'nullable|string|max:70', 'seo_description' => 'nullable|string|max:170', 'sort_order' => 'nullable|integer', 'is_active' => 'boolean',
            ]],
            'attributes' => ['model' => \App\Models\Attribute::class, 'search' => ['code', 'label'], 'order' => ['sort_order', 'asc'], 'rules' => fn ($id) => [
                'code' => 'required|string|max:64|regex:/^[a-z0-9_]+$/|unique:attributes,code'.($id ? ','.$id : ''), 'label' => 'required|string|max:150',
                'type' => 'required|in:boolean,number,text,select,multiselect', 'options' => 'nullable|array', 'unit' => 'nullable|string|max:20',
                'icon' => 'nullable|string|max:64', 'is_filterable' => 'boolean', 'sort_order' => 'nullable|integer',
            ]],
            'tags' => ['model' => \App\Models\Tag::class, 'search' => ['name', 'slug'], 'order' => ['name', 'asc'], 'rules' => fn ($id) => [
                'name' => 'required|string|max:100', 'slug' => 'nullable|string|max:120|alpha_dash|unique:tags,slug'.($id ? ','.$id : ''), 'is_approved' => 'boolean',
            ]],
            'cms-pages' => ['model' => \App\Models\CmsPage::class, 'search' => ['title', 'slug'], 'order' => ['title', 'asc'], 'rules' => fn ($id) => [
                'title' => 'required|string|max:191', 'slug' => 'nullable|string|max:150|alpha_dash|unique:cms_pages,slug'.($id ? ','.$id : ''),
                'content' => 'required|array', 'seo_title' => 'nullable|string|max:70', 'seo_description' => 'nullable|string|max:170', 'status' => 'required|in:draft,published',
            ]],
            'banners' => ['model' => \App\Models\Banner::class, 'search' => ['title'], 'order' => ['sort_order', 'asc'], 'rules' => fn ($id) => [
                'title' => 'required|string|max:150', 'placement' => 'required|in:home_hero,home_middle,search_sidebar,category_top,business_sidebar',
                'image_path' => 'nullable|string|max:255', 'link_url' => 'nullable|url|max:500', 'category_id' => 'nullable|integer|exists:categories,id',
                'province_id' => 'nullable|integer|exists:provinces,id', 'starts_at' => 'nullable|date', 'ends_at' => 'nullable|date|after:starts_at',
                'is_active' => 'boolean', 'sort_order' => 'nullable|integer',
            ]],
            'promotions' => ['model' => \App\Models\Promotion::class, 'search' => ['code', 'description'], 'order' => ['id', 'desc'], 'rules' => fn ($id) => [
                'code' => 'required|string|max:40|regex:/^[A-Z0-9_-]+$/|unique:promotions,code'.($id ? ','.$id : ''), 'description' => 'nullable|string|max:255',
                'discount_type' => 'required|in:percent,fixed,trial_days', 'discount_value' => 'required|integer|min:1', 'plan_id' => 'nullable|integer|exists:subscription_plans,id',
                'starts_at' => 'nullable|date', 'ends_at' => 'nullable|date|after:starts_at', 'max_redemptions' => 'nullable|integer|min:1',
                'gateway_coupon_id' => 'nullable|string|max:191', 'is_active' => 'boolean',
            ]],
            'featured-placements' => ['model' => \App\Models\FeaturedPlacement::class, 'search' => [], 'order' => ['id', 'desc'], 'with' => ['business:id,name,slug'], 'rules' => fn ($id) => [
                'business_id' => 'required|integer|exists:businesses,id', 'placement' => 'required|in:home_featured,home_recommended,category_top,location_top,search_boost',
                'category_id' => 'nullable|integer|exists:categories,id', 'province_id' => 'nullable|integer|exists:provinces,id',
                'starts_at' => 'required|date', 'ends_at' => 'nullable|date|after:starts_at', 'sort_order' => 'nullable|integer',
            ]],
            'templates' => ['model' => \App\Models\WebsiteTemplate::class, 'search' => ['name', 'code'], 'order' => ['sort_order', 'asc'], 'hidden' => ['structure'], 'rules' => fn ($id) => [
                'name' => 'sometimes|required|string|max:150', 'description' => 'nullable|string|max:500', 'is_active' => 'boolean', 'sort_order' => 'nullable|integer',
                'required_feature' => 'sometimes|required|in:builder.enabled,builder.templates.premium',
            ], 'no_create' => true],
            'redirects' => ['model' => \App\Models\Redirect::class, 'search' => ['from_path', 'to_path'], 'order' => ['id', 'desc'], 'scope' => ['scope' => 'portal'], 'rules' => fn ($id) => [
                'from_path' => ['required', 'string', 'max:500', 'regex:/^\/[^\s]*$/'], 'to_path' => ['required', 'string', 'max:500', 'regex:/^(\/[^\s]*|https?:\/\/[^\s]+)$/'],
                'status_code' => 'nullable|in:301,302,307,308,410',
            ]],
        ];
    }

    public function def(string $resource): array
    {
        return $this->resources()[$resource] ?? throw ApiException::notFound('Risorsa');
    }

    private function query(array $d)
    {
        $q = $d['model']::query();
        if (! empty($d['scope'])) { $q->where($d['scope']); }
        if (! empty($d['with'])) { $q->with($d['with']); }
        return $q;
    }

    public function list(string $resource, array $params)
    {
        $d = $this->def($resource);
        $q = $this->query($d)->orderBy(...$d['order']);
        if (! empty($params['q']) && $d['search']) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], $params['q']).'%';
            $q->where(fn ($w) => collect($d['search'])->each(fn ($c) => $w->orWhere($c, 'like', $term)));
        }
        $page = $q->paginate(min(200, (int) ($params['per_page'] ?? 50)));
        if (! empty($d['hidden'])) { $page->getCollection()->each->makeHidden($d['hidden']); }
        return $page;
    }

    public function find(string $resource, int $id): Model
    {
        return $this->query($this->def($resource))->findOrFail($id);
    }

    public function save(string $resource, array $input, ?int $id, ?int $userId): Model
    {
        $d = $this->def($resource);
        if (! $id && ! empty($d['no_create'])) {
            throw new ApiException('FORBIDDEN', 'I template sono definiti dal codice (TemplateLibrary): qui si possono solo attivare o modificare', 403);
        }
        $data = Validator::make($input, ($d['rules'])($id))->validate();
        $model = $id ? $this->find($resource, $id) : new $d['model']();
        $old = $model->exists ? $model->getAttributes() : [];
        // transazione: se after() rifiuta (es. categoria figlia di se stessa) non resta nulla di salvato
        return \Illuminate\Support\Facades\DB::transaction(function () use ($resource, $d, $model, $data, $userId, $id, $old) {
            // sort_order NOT NULL: coercizione qui (prima di prepare) perche' la chiamata dinamica
            // non garantisce il passaggio by-ref di $data su tutti i build PHP.
            if (in_array($resource, ['categories', 'attributes', 'banners', 'featured-placements', 'templates'], true)) {
                if (! array_key_exists('sort_order', $data) || $data['sort_order'] === null || $data['sort_order'] === '') {
                    $data['sort_order'] = $model->exists ? (int) ($model->sort_order ?? 0) : 0;
                } else {
                    $data['sort_order'] = (int) $data['sort_order'];
                }
            }
            $this->{'prepare'.Str::studly($resource)}($model, $data, $userId);
            $model->fill($data + ($d['scope'] ?? []));
            $model->save();
            $this->after($resource, $model);
            $this->audit->log('admin.'.$resource.($id ? '.updated' : '.created'), $model, array_intersect_key($old, $data), $data);
            return $model->fresh();
        });
    }

    public function delete(string $resource, int $id): void
    {
        $model = $this->find($resource, $id);
        if ($resource === 'categories' && (\App\Models\Category::where('parent_id', $id)->exists() || \Illuminate\Support\Facades\DB::table('business_categories')->where('category_id', $id)->exists())) {
            throw ApiException::conflict('CATEGORY_IN_USE', 'La categoria ha sottocategorie o attivita\' collegate: disattivala invece di eliminarla');
        }
        $model->delete();
        $this->after($resource, $model);
        $this->audit->log('admin.'.$resource.'.deleted', $model);
    }

    public function __call($name, $args)
    {
        if (str_starts_with($name, 'prepare')) { return null; } // nessuna preparazione specifica
        throw new \BadMethodCallException($name);
    }

    private function prepareCategories(Model $m, array &$data, ?int $userId = null): void
    {
        $data['slug'] = $data['slug'] ?? $m->slug ?? Str::slug($data['name']);
        // sort_order NOT NULL in DB: nullable in validation becomes null without a default
        if (! array_key_exists('sort_order', $data) || $data['sort_order'] === null || $data['sort_order'] === '') {
            $data['sort_order'] = $m->exists ? (int) ($m->sort_order ?? 0) : 0;
        } else {
            $data['sort_order'] = (int) $data['sort_order'];
        }
        if (! $m->exists) { $m->forceFill(['path' => '', 'depth' => 0]); }
    }

    private function prepareTags(Model $m, array &$data): void
    {
        $data['slug'] = $data['slug'] ?? $m->slug ?? Str::slug($data['name']);
    }

    private function prepareAttributes(Model $m, array &$data): void
    {
        if (! array_key_exists('sort_order', $data) || $data['sort_order'] === null) {
            $data['sort_order'] = $m->exists ? (int) ($m->sort_order ?? 0) : 0;
        }
    }

    private function prepareBanners(Model $m, array &$data): void
    {
        if (! array_key_exists('sort_order', $data) || $data['sort_order'] === null) {
            $data['sort_order'] = $m->exists ? (int) ($m->sort_order ?? 0) : 0;
        }
    }

    private function prepareCmsPages(Model $m, array &$data, ?int $userId): void
    {
        $data['slug'] = $data['slug'] ?? $m->slug ?? Str::slug($data['title']);
        $data['updated_by'] = $userId;
        if (($data['status'] ?? null) === 'published' && ! $m->published_at) { $data['published_at'] = now(); }
    }

    private function prepareFeaturedPlacements(Model $m, array &$data, ?int $userId): void
    {
        $data['source'] = $m->source ?? 'admin';
        $data['created_by'] = $m->created_by ?? $userId;
    }

    private function prepareRedirects(Model $m, array &$data): void
    {
        $data['status_code'] = $data['status_code'] ?? 301;
    }

    private function preparePromotions(Model $m, array &$data): void
    {
        $data['code'] = strtoupper($data['code']);
    }

    private function after(string $resource, Model $m): void
    {
        if ($resource === 'categories') {
            if ($m->exists) {
                $parent = $m->parent_id ? \App\Models\Category::find($m->parent_id) : null;
                if ($parent && str_starts_with($parent->path.'/', ($m->path ?: '#').'/')) {
                    throw new ApiException('VALIDATION_ERROR', 'Una categoria non puo\' essere figlia di se stessa o di una sua sottocategoria', 422, ['fields' => ['parent_id' => ['Scegli una categoria padre diversa']]]);
                }
                $path = $parent ? $parent->path.'/'.$m->id : (string) $m->id;
                if ($m->path !== $path) {
                    $old = $m->path;
                    $m->forceFill(['path' => $path, 'depth' => $parent ? $parent->depth + 1 : 0])->saveQuietly();
                    if ($old) {
                        \App\Models\Category::where('path', 'like', $old.'/%')->get()->each(fn ($c) => $c->forceFill(['path' => $path.substr($c->path, strlen($old)), 'depth' => substr_count($path.substr($c->path, strlen($old)), '/')])->saveQuietly());
                    }
                }
            }
            Cache::forget('categories:tree');
        }
        Cache::forget('public:home');
    }

    public function reorderCategories(array $ids): void
    {
        foreach (array_values($ids) as $i => $id) { \App\Models\Category::whereKey($id)->update(['sort_order' => $i]); }
        Cache::forget('categories:tree');
    }
}
