<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('statistic_events')) {
            Schema::table('statistic_events', function (Blueprint $table) {
                if (! Schema::hasColumn('statistic_events', 'visitor_city')) { $table->string('visitor_city', 120)->nullable()->after('country'); }
                if (! Schema::hasColumn('statistic_events', 'visitor_region')) { $table->string('visitor_region', 120)->nullable()->after('visitor_city'); }
                if (! Schema::hasColumn('statistic_events', 'visitor_latitude')) { $table->decimal('visitor_latitude', 10, 7)->nullable()->after('visitor_region'); }
                if (! Schema::hasColumn('statistic_events', 'visitor_longitude')) { $table->decimal('visitor_longitude', 10, 7)->nullable()->after('visitor_latitude'); }
                $table->index(['country', 'created_at'], 'statistic_events_visitor_country_index');
                $table->index(['visitor_city', 'created_at'], 'statistic_events_visitor_city_index');
            });
        }
        if (Schema::hasTable('search_logs')) {
            Schema::table('search_logs', function (Blueprint $table) {
                if (! Schema::hasColumn('search_logs', 'visitor_country')) { $table->char('visitor_country', 2)->nullable()->after('session_hash'); }
                if (! Schema::hasColumn('search_logs', 'visitor_city')) { $table->string('visitor_city', 120)->nullable()->after('visitor_country'); }
                if (! Schema::hasColumn('search_logs', 'visitor_region')) { $table->string('visitor_region', 120)->nullable()->after('visitor_city'); }
                if (! Schema::hasColumn('search_logs', 'visitor_latitude')) { $table->decimal('visitor_latitude', 10, 7)->nullable()->after('visitor_region'); }
                if (! Schema::hasColumn('search_logs', 'visitor_longitude')) { $table->decimal('visitor_longitude', 10, 7)->nullable()->after('visitor_latitude'); }
            });
        }
    }

    public function down(): void
    {
        foreach (['statistic_events' => ['visitor_city', 'visitor_region', 'visitor_latitude', 'visitor_longitude'], 'search_logs' => ['visitor_country', 'visitor_city', 'visitor_region', 'visitor_latitude', 'visitor_longitude']] as $table => $columns) {
            if (Schema::hasTable($table)) { Schema::table($table, fn (Blueprint $t) => $t->dropColumn(array_values(array_filter($columns, fn ($c) => Schema::hasColumn($table, $c))))); }
        }
    }
};
