<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Associa ogni abbonamento a un utente (titolare/pagante). */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('subscriptions', 'user_id')) {
            Schema::table('subscriptions', function (Blueprint $t) {
                $t->unsignedBigInteger('user_id')->nullable()->after('business_id');
                $t->index('user_id', 'subscriptions_user_id_index');
                $t->foreign('user_id', 'subscriptions_user_fk')->references('id')->on('users')->nullOnDelete();
            });
        }

        // Backfill: titolare business_owner dell'attivita'
        $ownerRoleId = DB::table('roles')->where('name', 'business_owner')->value('id');
        if ($ownerRoleId) {
            DB::statement(
                'UPDATE subscriptions s
                 INNER JOIN business_users bu ON bu.business_id = s.business_id AND bu.role_id = ?
                 SET s.user_id = bu.user_id
                 WHERE s.user_id IS NULL',
                [$ownerRoleId]
            );
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('subscriptions', 'user_id')) {
            Schema::table('subscriptions', function (Blueprint $t) {
                $t->dropForeign('subscriptions_user_fk');
                $t->dropIndex('subscriptions_user_id_index');
                $t->dropColumn('user_id');
            });
        }
    }
};
