<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/** Seeder dei test automatici: solo configurazione reale + geografia + template (nessun dato demo). */
class TestSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([ConfigurationSeeder::class, GeoSeeder::class, TemplateSeeder::class]);
    }
}
