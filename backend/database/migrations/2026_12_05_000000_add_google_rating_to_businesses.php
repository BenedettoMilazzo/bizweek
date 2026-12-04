<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            if (! Schema::hasColumn('businesses', 'google_rating')) {
                $table->decimal('google_rating', 2, 1)->nullable()->after('reviews_count');
            }
            if (! Schema::hasColumn('businesses', 'google_reviews_count')) {
                $table->unsignedInteger('google_reviews_count')->nullable()->after('google_rating');
            }
            if (! Schema::hasColumn('businesses', 'google_rating_synced_at')) {
                $table->timestamp('google_rating_synced_at')->nullable()->after('google_reviews_count');
            }
        });
    }

    public function down(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            foreach (['google_rating_synced_at', 'google_reviews_count', 'google_rating'] as $col) {
                if (Schema::hasColumn('businesses', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
