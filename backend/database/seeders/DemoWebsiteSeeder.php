<?php

namespace Database\Seeders;

use App\Models\Business;
use App\Models\Website;
use App\Services\Builder\WebsiteService;
use Illuminate\Database\Seeder;

/** DATI DEMO: siti di esempio per le attivita' demo con piano PREMIUM/PRO (creati e pubblicati con i servizi reali). */
class DemoWebsiteSeeder extends Seeder
{
    public function run(WebsiteService $sites): void
    {
        $map = ['Trattoria del Duomo (DEMO)' => ['restaurant-classic', 'trattoria-del-duomo-demo'], 'B&B Ai Benedettini (DEMO)' => ['hotel-bnb', 'bb-ai-benedettini-demo']];
        foreach ($map as $name => [$template, $slug]) {
            $b = Business::where('name', $name)->first();
            if (! $b || Website::withTrashed()->where('business_id', $b->id)->exists()) {
                continue;
            }
            $site = $sites->create($b, ['name' => str_replace(' (DEMO)', '', $name), 'slug' => $slug, 'template_code' => $template]);
            $sites->publish($b, $site, 'Pubblicazione demo');
        }
    }
}
