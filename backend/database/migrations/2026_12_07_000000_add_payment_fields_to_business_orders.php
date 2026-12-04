<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('business_orders', function (Blueprint $t) {
            $t->string('payment_method', 32)->nullable()->after('fulfilment');
            $t->string('payment_status', 24)->nullable()->after('payment_method');
            $t->timestamp('paid_at')->nullable()->after('payment_status');
        });
    }

    public function down(): void
    {
        Schema::table('business_orders', function (Blueprint $t) {
            $t->dropColumn(['payment_method', 'payment_status', 'paid_at']);
        });
    }
};
