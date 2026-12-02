<?php

use App\Support\SqlFile;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Schema completo di Insegna (Fase 1, 65 tabelle). L'unica fonte di verita' dello schema e'
 * database/schema/insegna_schema.sql, identico al file schema.sql consegnato in Fase 1:
 * la migrazione lo applica cosi' com'e' (colonne POINT SRID 4326, CHECK, colonne generate,
 * indici FULLTEXT/SPATIAL non esprimibili 1:1 con lo Schema Builder di Laravel 10).
 */
return new class extends Migration
{
    public function up(): void
    {
        SqlFile::run(database_path('schema/insegna_schema.sql'));
    }

    public function down(): void
    {
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        $tables = DB::select("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name <> 'migrations'");
        foreach ($tables as $row) {
            DB::statement('DROP TABLE IF EXISTS `'.$row->t.'`');
        }
        DB::statement('SET FOREIGN_KEY_CHECKS=1');
    }
};
