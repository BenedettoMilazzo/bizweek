<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Limite di attivita' per account (account.businesses.max).
 * Additiva: inserisce la funzionalita' se manca e la imposta a 1 su tutti i piani esistenti,
 * senza toccare eventuali valori gia' configurati.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        if (! DB::table('features')->where('code', 'account.businesses.max')->exists()) {
            DB::table('features')->insert([
                'code' => 'account.businesses.max',
                'name' => "Numero di attivita' per account",
                'type' => 'limit',
                'group_name' => 'account',
                'sort_order' => 18,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
        $fid = DB::table('features')->where('code', 'account.businesses.max')->value('id');
        $plans = DB::table('subscription_plans')->pluck('id');
        foreach ($plans as $pid) {
            $exists = DB::table('plan_features')->where('plan_id', $pid)->where('feature_id', $fid)->exists();
            if (! $exists) {
                DB::table('plan_features')->insert([
                    'plan_id' => $pid,
                    'feature_id' => $fid,
                    'value_int' => 1,
                ]);
            }
        }
    }

    public function down(): void
    {
        // non rimuove la funzionalita': i dati di configurazione restano
    }
};
