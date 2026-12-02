<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Regioni, province/UTS e comuni italiani dall'elenco ufficiale ISTAT (database/data/istat_comuni.csv),
 * con coordinate del centroide comunale e CAP. Fonte: ISTAT "Elenco comuni italiani" (CC BY 3.0 IT).
 */
class GeoSeeder extends Seeder
{
    public function run(): void
    {
        if (DB::table('municipalities')->exists()) {
            return;
        }
        $fh = fopen(database_path('data/istat_comuni.csv'), 'r');
        $header = fgetcsv($fh);
        $regions = $provinces = $muns = $caps = [];
        $now = now();
        while ($row = fgetcsv($fh)) {
            $r = array_combine($header, $row);
            $regions[$r['region_code']] ??= ['istat_code' => $r['region_code'], 'name' => $r['region'], 'slug' => Str::slug($r['region']), 'created_at' => $now];
            $provinces[$r['province_code']] ??= ['region_code' => $r['region_code'], 'istat_code' => $r['province_code'], 'name' => $r['province'], 'slug' => Str::slug($r['province']).'-provincia', 'abbreviation' => $r['abbreviation']];
            $muns[] = $r;
        }
        fclose($fh);
        DB::table('regions')->insert(array_values($regions));
        $regionIds = DB::table('regions')->pluck('id', 'istat_code');
        DB::table('provinces')->insert(array_map(fn ($p) => ['region_id' => $regionIds[$p['region_code']], 'istat_code' => $p['istat_code'], 'name' => $p['name'], 'slug' => $p['slug'], 'abbreviation' => $p['abbreviation'], 'created_at' => $now], array_values($provinces)));
        $provIds = DB::table('provinces')->pluck('id', 'istat_code');
        $slugs = [];
        foreach (array_chunk($muns, 1000) as $chunk) {
            $rows = [];
            foreach ($chunk as $m) {
                $slug = Str::slug($m['name']);
                if (isset($slugs[$slug])) { $slug .= '-'.strtolower($m['abbreviation']); }
                $slugs[$slug] = true;
                $rows[] = ['province_id' => $provIds[$m['province_code']], 'istat_code' => $m['istat_code'], 'cadastral_code' => $m['cadastral_code'] ?: null, 'name' => $m['name'], 'slug' => $slug,
                    'latitude' => $m['lat'] !== '' ? $m['lat'] : null, 'longitude' => $m['lng'] !== '' ? $m['lng'] : null, 'population' => $m['population'] !== '' ? (int) $m['population'] : null, 'created_at' => $now];
            }
            DB::table('municipalities')->insert($rows);
        }
        $munIds = DB::table('municipalities')->pluck('id', 'istat_code');
        foreach ($muns as $m) {
            foreach (array_filter(explode('|', $m['caps'])) as $cap) {
                $caps[] = ['municipality_id' => $munIds[$m['istat_code']], 'code' => $cap];
            }
        }
        foreach (array_chunk($caps, 2000) as $chunk) {
            DB::table('postal_codes')->insertOrIgnore($chunk);
        }
    }
}
