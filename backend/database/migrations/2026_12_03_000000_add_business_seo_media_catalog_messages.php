<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('businesses', 'og_title')) {
            Schema::table('businesses', function (Blueprint $table) {
                $table->string('og_title', 120)->nullable()->after('seo_noindex');
                $table->string('og_description', 300)->nullable()->after('og_title');
                $table->string('twitter_title', 120)->nullable()->after('og_description');
                $table->string('twitter_description', 300)->nullable()->after('twitter_title');
            });
        }

        if (Schema::hasTable('business_messages')) {
            return;
        }
        Schema::create('business_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained('businesses')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('email', 191);
            $table->string('phone', 40)->nullable();
            $table->string('subject', 150)->nullable();
            $table->text('body');
            $table->enum('status', ['new', 'read', 'archived', 'spam'])->default('new');
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->timestamps();
            $table->index(['business_id', 'status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('business_messages');
        if (Schema::hasColumn('businesses', 'og_title')) {
            Schema::table('businesses', function (Blueprint $table) {
                $table->dropColumn(['og_title', 'og_description', 'twitter_title', 'twitter_description']);
            });
        }
    }
};
