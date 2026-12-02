<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Esegue un file SQL statement per statement (rispetta stringhe e commenti),
 * cosi' un errore in uno statement non viene ignorato silenziosamente.
 */
class SqlFile
{
    public static function statements(string $sql): array
    {
        $out = [];
        $buf = '';
        $len = strlen($sql);
        $quote = null;
        for ($i = 0; $i < $len; $i++) {
            $c = $sql[$i];
            if ($quote === null && $c === '-' && ($sql[$i + 1] ?? '') === '-') {
                $nl = strpos($sql, "\n", $i);
                $i = $nl === false ? $len : $nl;
                $buf .= "\n";
                continue;
            }
            if ($quote !== null) {
                $buf .= $c;
                if ($c === '\\') { $buf .= $sql[++$i] ?? ''; continue; }
                if ($c === $quote) { $quote = null; }
                continue;
            }
            if ($c === "'" || $c === '"' || $c === '`') { $quote = $c; $buf .= $c; continue; }
            if ($c === ';') {
                if (trim($buf) !== '') { $out[] = trim($buf); }
                $buf = '';
                continue;
            }
            $buf .= $c;
        }
        if (trim($buf) !== '') { $out[] = trim($buf); }
        return $out;
    }

    public static function run(string $path, ?string $connection = null): int
    {
        $db = DB::connection($connection);
        $n = 0;
        foreach (self::statements(file_get_contents($path)) as $stmt) {
            $db->unprepared($stmt);
            $n++;
        }
        return $n;
    }
}
