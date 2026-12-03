<?php

use App\Services\Access\RoleCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Livelli di accesso admin / editor / user / customer + moduli collegati.
 * Solo modifiche additive (nuove tabelle, una colonna nullable): nessun dato esistente viene eliminato.
 * Compatibile con MySQL 8 e MariaDB 10.4+ (XAMPP): niente CHECK con funzioni, niente colonne generate.
 *
 *  - role_section_access / user_section_access: limitazioni delle voci di sidebar per gli editor
 *  - business_follows / business_updates: i clienti seguono le schede e ricevono aggiornamenti
 *  - business_messages.user_id + business_message_replies: conversazioni cliente <-> attivita'/piattaforma
 *  - business_orders / business_order_items: ordini dai cataloghi (nessun pagamento online)
 *  - business_bookings: prenotazioni
 *  - business_coupons: coupon e promozioni dell'attivita'
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('role_section_access')) {
            Schema::create('role_section_access', function (Blueprint $t) {
                $t->unsignedBigInteger('role_id');
                $t->string('section_key', 64);
                $t->boolean('enabled')->default(true);
                $t->unsignedBigInteger('updated_by')->nullable();
                $t->timestamps();
                $t->primary(['role_id', 'section_key']);
                $t->foreign('role_id', 'role_section_access_role_fk')->references('id')->on('roles')->cascadeOnDelete();
                $t->foreign('updated_by', 'role_section_access_updated_by_fk')->references('id')->on('users')->nullOnDelete();
            });
        }
        if (! Schema::hasTable('user_section_access')) {
            Schema::create('user_section_access', function (Blueprint $t) {
                $t->unsignedBigInteger('user_id');
                $t->string('section_key', 64);
                $t->boolean('enabled');
                $t->unsignedBigInteger('updated_by')->nullable();
                $t->timestamps();
                $t->primary(['user_id', 'section_key']);
                $t->foreign('user_id', 'user_section_access_user_fk')->references('id')->on('users')->cascadeOnDelete();
                $t->foreign('updated_by', 'user_section_access_updated_by_fk')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('business_follows')) {
            Schema::create('business_follows', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('user_id');
                $t->unsignedBigInteger('business_id');
                $t->boolean('notify')->default(true);
                $t->timestamps();
                $t->unique(['user_id', 'business_id'], 'business_follows_user_business_unique');
                $t->index(['business_id', 'created_at'], 'business_follows_business_index');
                $t->foreign('user_id', 'business_follows_user_fk')->references('id')->on('users')->cascadeOnDelete();
                $t->foreign('business_id', 'business_follows_business_fk')->references('id')->on('businesses')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('business_coupons')) {
            Schema::create('business_coupons', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('business_id');
                $t->string('code', 40);
                $t->string('title', 150);
                $t->text('description')->nullable();
                $t->enum('discount_type', ['percent', 'fixed', 'free'])->default('percent');
                $t->unsignedInteger('discount_value')->default(0)->comment('percent: 1-100; fixed: centesimi; free: 0 (offerta descrittiva)');
                $t->unsignedInteger('min_order_cents')->nullable();
                $t->timestamp('starts_at')->nullable();
                $t->timestamp('ends_at')->nullable();
                $t->unsignedInteger('max_redemptions')->nullable();
                $t->unsignedInteger('redemptions_count')->default(0);
                $t->boolean('is_active')->default(true);
                $t->unsignedBigInteger('created_by')->nullable();
                $t->timestamps();
                $t->unique(['business_id', 'code'], 'business_coupons_code_unique');
                $t->index(['business_id', 'is_active'], 'business_coupons_active_index');
                $t->foreign('business_id', 'business_coupons_business_fk')->references('id')->on('businesses')->cascadeOnDelete();
                $t->foreign('created_by', 'business_coupons_created_by_fk')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('business_updates')) {
            Schema::create('business_updates', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('business_id');
                $t->unsignedBigInteger('user_id')->nullable()->comment('autore');
                $t->string('type', 20)->default('news')->comment('news | coupon');
                $t->string('title', 150);
                $t->text('body')->nullable();
                $t->string('link_url', 500)->nullable();
                $t->unsignedBigInteger('coupon_id')->nullable();
                $t->timestamp('published_at')->nullable();
                $t->timestamps();
                $t->index(['business_id', 'published_at'], 'business_updates_business_index');
                $t->foreign('business_id', 'business_updates_business_fk')->references('id')->on('businesses')->cascadeOnDelete();
                $t->foreign('user_id', 'business_updates_user_fk')->references('id')->on('users')->nullOnDelete();
                $t->foreign('coupon_id', 'business_updates_coupon_fk')->references('id')->on('business_coupons')->nullOnDelete();
            });
        }

        if (Schema::hasTable('business_messages') && ! Schema::hasColumn('business_messages', 'user_id')) {
            Schema::table('business_messages', function (Blueprint $t) {
                $t->unsignedBigInteger('user_id')->nullable()->after('business_id')->comment('cliente registrato che ha scritto');
                $t->index(['user_id', 'created_at'], 'business_messages_user_index');
                $t->foreign('user_id', 'business_messages_user_fk')->references('id')->on('users')->nullOnDelete();
            });
        }
        if (! Schema::hasTable('business_message_replies')) {
            Schema::create('business_message_replies', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('message_id');
                $t->unsignedBigInteger('user_id')->nullable()->comment('autore');
                $t->enum('sender_type', ['business', 'platform', 'customer']);
                $t->text('body');
                $t->timestamp('read_at')->nullable();
                $t->timestamps();
                $t->index(['message_id', 'created_at'], 'business_message_replies_message_index');
                $t->foreign('message_id', 'business_message_replies_message_fk')->references('id')->on('business_messages')->cascadeOnDelete();
                $t->foreign('user_id', 'business_message_replies_user_fk')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('business_orders')) {
            Schema::create('business_orders', function (Blueprint $t) {
                $t->id();
                $t->string('number', 24)->unique('business_orders_number_unique');
                $t->unsignedBigInteger('business_id');
                $t->unsignedBigInteger('user_id')->nullable()->comment('cliente');
                $t->string('customer_name', 120);
                $t->string('customer_email', 191);
                $t->string('customer_phone', 40)->nullable();
                $t->enum('status', ['pending', 'confirmed', 'ready', 'completed', 'cancelled', 'rejected'])->default('pending');
                $t->enum('fulfilment', ['pickup', 'delivery'])->default('pickup');
                $t->string('delivery_address', 255)->nullable();
                $t->text('notes')->nullable();
                $t->text('business_note')->nullable();
                $t->unsignedInteger('subtotal_cents');
                $t->unsignedInteger('discount_cents')->default(0);
                $t->unsignedInteger('total_cents');
                $t->char('currency', 3)->default('EUR');
                $t->unsignedBigInteger('coupon_id')->nullable();
                $t->string('coupon_code', 40)->nullable();
                $t->timestamp('status_changed_at')->nullable();
                $t->timestamps();
                $t->index(['business_id', 'status', 'created_at'], 'business_orders_business_index');
                $t->index(['user_id', 'created_at'], 'business_orders_user_index');
                $t->foreign('business_id', 'business_orders_business_fk')->references('id')->on('businesses')->cascadeOnDelete();
                $t->foreign('user_id', 'business_orders_user_fk')->references('id')->on('users')->nullOnDelete();
                $t->foreign('coupon_id', 'business_orders_coupon_fk')->references('id')->on('business_coupons')->nullOnDelete();
            });
        }
        if (! Schema::hasTable('business_order_items')) {
            Schema::create('business_order_items', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('order_id');
                $t->unsignedBigInteger('product_id')->nullable();
                $t->string('name', 150);
                $t->unsignedInteger('unit_price_cents');
                $t->unsignedSmallInteger('quantity');
                $t->unsignedInteger('total_cents');
                $t->timestamps();
                $t->index('order_id', 'business_order_items_order_index');
                $t->foreign('order_id', 'business_order_items_order_fk')->references('id')->on('business_orders')->cascadeOnDelete();
                $t->foreign('product_id', 'business_order_items_product_fk')->references('id')->on('business_products')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('business_bookings')) {
            Schema::create('business_bookings', function (Blueprint $t) {
                $t->id();
                $t->unsignedBigInteger('business_id');
                $t->unsignedBigInteger('user_id')->nullable()->comment('cliente registrato (se presente)');
                $t->string('customer_name', 120);
                $t->string('customer_email', 191)->nullable();
                $t->string('customer_phone', 40)->nullable();
                $t->string('service', 191)->nullable();
                $t->dateTime('starts_at');
                $t->dateTime('ends_at')->nullable();
                $t->unsignedSmallInteger('party_size')->nullable();
                $t->enum('status', ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'])->default('pending');
                $t->text('notes')->nullable();
                $t->enum('source', ['manual', 'portal', 'admin'])->default('manual');
                $t->unsignedBigInteger('created_by')->nullable();
                $t->timestamps();
                $t->index(['business_id', 'starts_at'], 'business_bookings_business_index');
                $t->index('user_id', 'business_bookings_user_index');
                $t->foreign('business_id', 'business_bookings_business_fk')->references('id')->on('businesses')->cascadeOnDelete();
                $t->foreign('user_id', 'business_bookings_user_fk')->references('id')->on('users')->nullOnDelete();
                $t->foreign('created_by', 'business_bookings_created_by_fk')->references('id')->on('users')->nullOnDelete();
            });
        }

        // ruoli/permessi: solo su database gia' configurati (su database vuoti ci pensa il ConfigurationSeeder)
        if (DB::table('roles')->exists()) {
            RoleCatalog::apply(true);
        }
    }

    public function down(): void
    {
        // rimuove solo cio' che questa migrazione ha creato; ruoli e assegnazioni restano (dati)
        Schema::dropIfExists('business_bookings');
        Schema::dropIfExists('business_order_items');
        Schema::dropIfExists('business_orders');
        Schema::dropIfExists('business_message_replies');
        if (Schema::hasColumn('business_messages', 'user_id')) {
            Schema::table('business_messages', function (Blueprint $t) {
                $t->dropForeign('business_messages_user_fk');
                $t->dropIndex('business_messages_user_index');
                $t->dropColumn('user_id');
            });
        }
        Schema::dropIfExists('business_updates');
        Schema::dropIfExists('business_coupons');
        Schema::dropIfExists('business_follows');
        Schema::dropIfExists('user_section_access');
        Schema::dropIfExists('role_section_access');
    }
};
