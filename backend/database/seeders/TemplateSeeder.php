<?php

namespace Database\Seeders;

use App\Models\WebsiteTemplate;
use App\Models\WebsiteTheme;
use App\Services\Builder\TemplateLibrary;
use Illuminate\Database\Seeder;

/** 13 template di settore + temi preset (configurazione di piattaforma, modificabile dal backoffice). */
class TemplateSeeder extends Seeder
{
    public function run(): void
    {
        $lib = app(TemplateLibrary::class);
        foreach ($lib->all() as $i => $t) {
            WebsiteTemplate::withTrashed()->updateOrCreate(['code' => $t['code']], [
                'name' => $t['name'],
                'sector' => $t['sector'],
                'description' => $t['description'],
                'thumbnail_path' => null,
                'schema_version' => 1,
                'structure' => ['settings' => $t['settings'], 'pages' => $t['pages']],
                'default_theme' => $t['theme'],
                'required_feature' => $t['premium'] ? 'builder.templates.premium' : 'builder.enabled',
                'is_active' => 1,
                'sort_order' => $i,
            ]);
            WebsiteTheme::updateOrCreate(['code' => $t['code']], ['name' => 'Tema '.$t['name'], 'is_preset' => 1, 'tokens' => $t['theme']]);
        }
    }
}
