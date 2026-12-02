<?php

namespace App\Services\Business;

use App\Models\Municipality;
use App\Models\Province;
use App\Models\Region;
use Illuminate\Database\Query\Expression;
use Illuminate\Support\Facades\DB;

class GeoService
{
    /** POINT in SRID 4326 (ordine assi del sistema geografico: latitudine, longitudine). */
    public function point(float $lat, float $lng): Expression
    {
        return DB::raw(sprintf("ST_GeomFromText('POINT(%F %F)', 4326)", $lat, $lng));
    }

    public function regions()
    {
        return Region::orderBy('name')->get(['id', 'istat_code', 'name', 'slug']);
    }

    public function provincesOfRegion(string $slug)
    {
        return Region::where('slug', $slug)->firstOrFail()->provinces()->orderBy('name')->get(['id', 'region_id', 'name', 'slug', 'abbreviation']);
    }

    public function municipalitiesOfProvince(string $slug)
    {
        return Province::where('slug', $slug)->firstOrFail()->municipalities()->orderBy('name')->get(['id', 'name', 'slug', 'latitude', 'longitude']);
    }

    /** Autocompletamento comuni (con sigla provincia) per i form e la ricerca. */
    public function search(string $q, int $limit = 10)
    {
        $q = trim($q);
        if (mb_strlen($q) < 2) {
            return collect();
        }
        return Municipality::query()
            ->join('provinces', 'provinces.id', '=', 'municipalities.province_id')
            ->where('municipalities.name', 'like', $q.'%')
            ->orderByRaw('municipalities.population IS NULL, municipalities.population DESC')
            ->limit($limit)
            ->get(['municipalities.id', 'municipalities.name', 'municipalities.slug', 'municipalities.latitude', 'municipalities.longitude', 'provinces.abbreviation as province', 'provinces.slug as province_slug'])
            ->map(function ($m) {
                $m->postal_codes = DB::table('postal_codes')->where('municipality_id', $m->id)->pluck('code');
                return $m;
            });
    }
}
