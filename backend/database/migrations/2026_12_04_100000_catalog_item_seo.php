<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** SEO dedicata per singoli prodotti e servizi del catalogo. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['business_products', 'business_services'] as $table) {
            Schema::table($table, function (Blueprint $t) use ($table) {
                if (! Schema::hasColumn($table, 'seo_title')) {
                    $t->string('seo_title', 70)->nullable()->after('media_id');
                }
                if (! Schema::hasColumn($table, 'seo_description')) {
                    $t->string('seo_description', 170)->nullable()->after('seo_title');
                }
                if (! Schema::hasColumn($table, 'seo_noindex')) {
                    $t->boolean('seo_noindex')->default(false)->after('seo_description');
                }
            });
        }
    }

    public function down(): void
    {
        foreach (['business_products', 'business_services'] as $table) {
            Schema::table($table, function (Blueprint $t) use ($table) {
                foreach (['seo_noindex', 'seo_description', 'seo_title'] as $col) {
                    if (Schema::hasColumn($table, $col)) {
                        $t->dropColumn($col);
                    }
                }
            });
        }
    }
};
