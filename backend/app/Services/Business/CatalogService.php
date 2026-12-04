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
        return $this->model($kind)::where('business_id', $b->id)
            ->with('media')
            ->orderBy('sort_order')
            ->get()
            ->map(fn ($item) => $this->present($item));
    }

    public function present($item): array
    {
        $data = $item->toArray();
        unset($data['media']);
        $data['media_url'] = $item->media?->url;
        $data['media_id'] = $item->media_id;

        return $data;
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

    public function create(Business $b, string $kind, array $data, bool $bypassPlanGates = false)
    {
        $this->checkPrices($data);
        if (! $bypassPlanGates) {
            $this->gate->ensureWithinLimit($b, 'catalog.items.max', $this->count($b));
        }
        $cls = $this->model($kind);
        $data['business_id'] = $b->id;
        $data['slug'] = $this->slugs->unique($data['name'], $cls, 'slug', null, 160, ['business_id' => $b->id]);
        $data['sort_order'] = ($cls::where('business_id', $b->id)->max('sort_order') ?? -1) + 1;
        $item = $cls::create($data);
        $b->touch();
        $item->load('media');

        return $this->present($item);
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
        $item->load('media');

        return $this->present($item->fresh(['media']));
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

    /**
     * Import massivo prodotti: aggiorna se SKU coincide, altrimenti crea.
     * @param  array<int, array<string, mixed>>  $rows
     * @return array{created:int,updated:int,skipped:int,errors:array<int,array{row:int,message:string}>,items_count:int}
     */
    public function importProducts(Business $b, array $rows, bool $bypassPlanGates = false): array
    {
        $created = 0;
        $updated = 0;
        $skipped = 0;
        $errors = [];
        $allowedAvail = ['in_stock', 'out_of_stock', 'on_request', 'preorder'];

        DB::transaction(function () use ($b, $rows, $bypassPlanGates, $allowedAvail, &$created, &$updated, &$skipped, &$errors) {
            foreach (array_values($rows) as $i => $raw) {
                $rowNum = $i + 1;
                try {
                    $data = $this->normalizeProductImportRow(is_array($raw) ? $raw : [], $allowedAvail);
                    if ($data === null) {
                        $skipped++;
                        continue;
                    }
                    $this->checkPrices($data);

                    $sku = $data['sku'] ?? null;
                    $existing = $sku
                        ? BusinessProduct::where('business_id', $b->id)->where('sku', $sku)->first()
                        : null;

                    if ($existing) {
                        unset($data['business_id']);
                        if (isset($data['name']) && $data['name'] !== $existing->name) {
                            $data['slug'] = $this->slugs->unique($data['name'], BusinessProduct::class, 'slug', $existing->id, 160, ['business_id' => $b->id]);
                        }
                        $existing->update($data);
                        $updated++;
                    } else {
                        if (! $bypassPlanGates) {
                            $this->gate->ensureWithinLimit($b, 'catalog.items.max', $this->count($b));
                        }
                        $data['business_id'] = $b->id;
                        $data['slug'] = $this->slugs->unique($data['name'], BusinessProduct::class, 'slug', null, 160, ['business_id' => $b->id]);
                        $data['sort_order'] = (BusinessProduct::where('business_id', $b->id)->max('sort_order') ?? -1) + 1;
                        if (! array_key_exists('is_active', $data)) {
                            $data['is_active'] = true;
                        }
                        if (! array_key_exists('availability', $data) || ! $data['availability']) {
                            $data['availability'] = 'in_stock';
                        }
                        BusinessProduct::create($data);
                        $created++;
                    }
                } catch (\Throwable $e) {
                    $msg = $e instanceof \Illuminate\Validation\ValidationException
                        ? collect($e->errors())->flatten()->first() ?: $e->getMessage()
                        : $e->getMessage();
                    $errors[] = ['row' => $rowNum, 'message' => (string) $msg];
                    $skipped++;
                }
            }
            $b->touch();
        });

        return [
            'created' => $created,
            'updated' => $updated,
            'skipped' => $skipped,
            'errors' => $errors,
            'items_count' => BusinessProduct::where('business_id', $b->id)->count(),
        ];
    }

    /** @param  array<string, mixed>  $raw */
    private function normalizeProductImportRow(array $raw, array $allowedAvail): ?array
    {
        $get = function (array $keys) use ($raw) {
            foreach ($keys as $k) {
                if (array_key_exists($k, $raw) && $raw[$k] !== null && $raw[$k] !== '') {
                    return $raw[$k];
                }
            }

            return null;
        };

        $name = trim((string) ($get(['name', 'nome', 'Name', 'Nome']) ?? ''));
        if ($name === '') {
            return null;
        }

        $data = ['name' => mb_substr($name, 0, 150)];

        $sku = $get(['sku', 'SKU', 'codice', 'code']);
        if ($sku !== null) {
            $sku = trim((string) $sku);
            $data['sku'] = $sku !== '' ? mb_substr($sku, 0, 64) : null;
        }

        $desc = $get(['description', 'descrizione', 'Descrizione']);
        if ($desc !== null) {
            $data['description'] = mb_substr(trim((string) $desc), 0, 3000) ?: null;
        }

        $brand = $get(['brand', 'marca', 'Marca']);
        if ($brand !== null) {
            $data['brand'] = mb_substr(trim((string) $brand), 0, 100) ?: null;
        }

        foreach ([['price', ['price', 'prezzo', 'Prezzo']], ['sale_price', ['sale_price', 'prezzo_scontato', 'prezzo scontato', 'Prezzo scontato']]] as [$field, $keys]) {
            $v = $get($keys);
            if ($v === null || $v === '') {
                continue;
            }
            if (is_string($v)) {
                $v = str_replace(['€', ' '], '', $v);
                $v = str_replace(',', '.', $v);
            }
            if (! is_numeric($v)) {
                throw \Illuminate\Validation\ValidationException::withMessages([$field => ['Valore non numerico']]);
            }
            $data[$field] = round((float) $v, 2);
        }

        $avail = $get(['availability', 'disponibilita', 'disponibilità', 'Disponibilita']);
        if ($avail !== null && $avail !== '') {
            $mapped = $this->mapAvailability((string) $avail);
            if (! in_array($mapped, $allowedAvail, true)) {
                throw \Illuminate\Validation\ValidationException::withMessages(['availability' => ['Disponibilita\' non valida']]);
            }
            $data['availability'] = $mapped;
        }

        $active = $get(['is_active', 'visibile', 'attivo', 'active', 'Visibile']);
        if ($active !== null && $active !== '') {
            $data['is_active'] = $this->mapBool($active);
        }

        return $data;
    }

    private function mapAvailability(string $v): string
    {
        $k = strtolower(trim(str_replace(['à', 'á'], 'a', $v)));
        $k = str_replace([' ', '-'], '_', $k);

        return match ($k) {
            'in_stock', 'disponibile', 'available', 'si', 'yes' => 'in_stock',
            'out_of_stock', 'esaurito', 'non_disponibile', 'unavailable' => 'out_of_stock',
            'on_request', 'su_richiesta', 'richiesta' => 'on_request',
            'preorder', 'preordine', 'pre_order' => 'preorder',
            default => $k,
        };
    }

    private function mapBool(mixed $v): bool
    {
        if (is_bool($v)) {
            return $v;
        }
        if (is_numeric($v)) {
            return (int) $v === 1;
        }
        $k = strtolower(trim((string) $v));

        return in_array($k, ['1', 'true', 'si', 'sì', 'yes', 'y', 'visibile', 'attivo', 'on'], true);
    }
}
