<?php

use App\Support\Access\AccessLevel;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Utenti e Impostazioni diventano riservate al livello admin:
 * non si possono piu' delegare agli editor (ne' per ruolo ne' per singolo utente).
 * Additiva: non elimina tabelle ne' account; spegne solo le deleghe di quelle due voci.
 */
return new class extends Migration
{
    public function up(): void
    {
        $keys = ['utenti', 'impostazioni'];
        $roleIds = DB::table('roles')->where('scope', 'platform')
            ->whereNotIn('name', array_merge(AccessLevel::ADMIN_ROLES, AccessLevel::NON_STAFF_ROLES))
            ->pluck('id');
        $now = now();
        foreach ($roleIds as $rid) {
            foreach ($keys as $key) {
                DB::table('role_section_access')->updateOrInsert(
                    ['role_id' => $rid, 'section_key' => $key],
                    ['enabled' => 0, 'updated_at' => $now, 'created_at' => $now],
                );
            }
        }
        DB::table('user_section_access')->whereIn('section_key', $keys)->update(['enabled' => 0, 'updated_at' => $now]);

    }

    public function down(): void
    {
        // non ripristina le deleghe: la policy resta quella del codice
    }
};
