<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessLocation;
use App\Models\Municipality;
use App\Services\Billing\FeatureGate;
use Illuminate\Support\Facades\DB;

class LocationService
{
    public function __construct(private GeoService $geo, private FeatureGate $gate) {}

    public function list(Business $b)
    {
        return BusinessLocation::with('municipality.province:id,abbreviation')->where('business_id', $b->id)->orderByDesc('is_primary')->orderBy('sort_order')->get();
    }

    public function create(Business $b, array $data, bool $skipLimit = false): BusinessLocation
    {
        if (! $skipLimit) {
            $this->gate->ensureWithinLimit($b, 'listing.locations.max', BusinessLocation::withoutGlobalScopes()->where('business_id', $b->id)->count());
        }
        $data = $this->normalize($data);
        return DB::transaction(function () use ($b, $data) {
            if (! empty($data['is_primary'])) {
                BusinessLocation::withoutGlobalScopes()->where('business_id', $b->id)->update(['is_primary' => 0]);
            }
            $loc = BusinessLocation::create(array_merge($data, ['business_id' => $b->id]));
            $b->touch();
            return $loc->fresh('municipality');
        });
    }

    public function update(Business $b, BusinessLocation $loc, array $data): BusinessLocation
    {
        $data = $this->normalize(array_merge($loc->only(['municipality_id', 'latitude', 'longitude']), $data));
        return DB::transaction(function () use ($b, $loc, $data) {
            if (! empty($data['is_primary'])) {
                BusinessLocation::withoutGlobalScopes()->where('business_id', $b->id)->where('id', '!=', $loc->id)->update(['is_primary' => 0]);
            }
            $loc->update($data);
            $b->touch();
            return $loc->fresh('municipality');
        });
    }

    public function delete(Business $b, BusinessLocation $loc): void
    {
        if ($loc->is_primary) {
            throw ApiException::conflict('PRIMARY_LOCATION', 'Non puoi eliminare la sede principale: impostane prima un\'altra');
        }
        $loc->delete();
        $b->touch();
    }

    private function normalize(array $data): array
    {
        $m = Municipality::findOrFail($data['municipality_id']);
        // senza coordinate esplicite si usa il centroide del comune (nessun geocoder esterno)
        $data['latitude'] = isset($data['latitude']) && $data['latitude'] !== null ? (float) $data['latitude'] : (float) $m->latitude;
        $data['longitude'] = isset($data['longitude']) && $data['longitude'] !== null ? (float) $data['longitude'] : (float) $m->longitude;
        if (! $data['latitude'] && ! $data['longitude']) {
            throw new ApiException('VALIDATION_ERROR', 'Coordinate mancanti', 422, ['fields' => ['latitude' => ['Indica la posizione sulla mappa']]]);
        }
        $data['geo_point'] = $this->geo->point($data['latitude'], $data['longitude']);
        $data['is_primary'] = (bool) ($data['is_primary'] ?? false);
        return array_intersect_key($data, array_flip(['name', 'is_primary', 'address_line', 'street_number', 'address_extra', 'municipality_id', 'postal_code', 'latitude', 'longitude', 'geo_point', 'phone', 'email', 'sort_order']));
    }
}
