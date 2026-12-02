<?php

namespace App\Services\Business;

use App\Models\Business;
use App\Models\BusinessProduct;
use App\Models\BusinessService as ServiceItem;
use App\Services\Billing\FeatureGate;
use Illuminate\Support\Facades\DB;

/** Servizi e prodotti: condividono il limite di piano catalog.items.max. */
class CatalogService
{
    public function __construct(private FeatureGate $gate, private SlugService $slugs) {}

    private function model(string $kind): string
    {
        return $kind === 'products' ? BusinessProduct::class : ServiceItem::class;
    }

    public function list(Business $b, string $kind)
    {
        return $this->model($kind)::where('business_id', $b->id)->orderBy('sort_order')->get();
    }

    public function count(Business $b): int
    {
        return ServiceItem::withoutGlobalScopes()->where('business_id', $b->id)->whereNull('deleted_at')->count()
            + BusinessProduct::withoutGlobalScopes()->where('business_id', $b->id)->whereNull('deleted_at')->count();
    }

    /** Coerenza prezzi sul record risultante (anche per aggiornamenti parziali). */
    private function checkPrices(array $merged): void
    {
        $err = [];
        if (isset($merged['price_from'], $merged['price_to']) && $merged['price_to'] < $merged['price_from']) {
            $err['price_to'] = ['Il prezzo massimo deve essere maggiore o uguale al minimo'];
        }
        if (isset($merged['price'], $merged['sale_price']) && $merged['sale_price'] > $merged['price']) {
            $err['sale_price'] = ['Il prezzo scontato non puo\' superare il prezzo'];
        }
        if ($err) {
            throw \Illuminate\Validation\ValidationException::withMessages($err);
        }
    }

    public function create(Business $b, string $kind, array $data)
    {
        $this->checkPrices($data);
        $this->gate->ensureWithinLimit($b, 'catalog.items.max', $this->count($b));
        $cls = $this->model($kind);
        $data['business_id'] = $b->id;
        $data['slug'] = $this->slugs->unique($data['name'], $cls, 'slug', null, 160, ['business_id' => $b->id]);
        $data['sort_order'] = ($cls::where('business_id', $b->id)->max('sort_order') ?? -1) + 1;
        $item = $cls::create($data);
        $b->touch();
        return $item;
    }

    public function update(Business $b, string $kind, int $id, array $data)
    {
        $item = $this->model($kind)::where('business_id', $b->id)->findOrFail($id);
        $this->checkPrices(array_merge($item->only(['price_from', 'price_to', 'price', 'sale_price']), $data));
        if (isset($data['name']) && $data['name'] !== $item->name) {
            $data['slug'] = $this->slugs->unique($data['name'], $this->model($kind), 'slug', $item->id, 160, ['business_id' => $b->id]);
        }
        $item->update($data);
        $b->touch();
        return $item;
    }

    public function delete(Business $b, string $kind, int $id): void
    {
        $this->model($kind)::where('business_id', $b->id)->findOrFail($id)->delete();
        $b->touch();
    }

    public function reorder(Business $b, string $kind, array $ids): void
    {
        DB::transaction(function () use ($b, $kind, $ids) {
            foreach (array_values($ids) as $i => $id) {
                $this->model($kind)::where('business_id', $b->id)->whereKey($id)->update(['sort_order' => $i]);
            }
            $b->touch();
        });
    }
}
