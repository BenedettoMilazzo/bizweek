<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([ConfigurationSeeder::class, GeoSeeder::class, TemplateSeeder::class]);
        // Dati DEMO: solo fuori produzione e solo se SEED_DEMO=true (default in sviluppo). Sono marcati "(DEMO)".
        if (! app()->isProduction() && filter_var(env('SEED_DEMO', true), FILTER_VALIDATE_BOOLEAN)) {
            $this->call(DemoSeeder::class);
        }
    }
}
