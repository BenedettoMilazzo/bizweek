<?php

namespace App\Services\Settings;

use App\Exceptions\ApiException;
use Illuminate\Support\Facades\File;

/** Lettura/scrittura sicura di chiavi nel file .env della root Laravel. */
final class EnvFileService
{
    public function path(): string
    {
        return base_path('.env');
    }

    public function get(string $key, ?string $default = null): ?string
    {
        $env = $this->readMap();
        return array_key_exists($key, $env) ? $env[$key] : $default;
    }

    /** @param  array<string, string|null>  $values */
    public function setMany(array $values): void
    {
        $path = $this->path();
        if (! File::exists($path) || ! File::isWritable($path)) {
            throw new ApiException('ENV_NOT_WRITABLE', 'Il file .env non e\' scrivibile', 500);
        }
        $content = File::get($path);
        foreach ($values as $key => $value) {
            $content = $this->upsertLine($content, (string) $key, $value);
        }
        File::put($path, $content);
    }

    /** @return array{host:string,port:string,database:string,username:string,password_set:bool} */
    public function databaseConfig(): array
    {
        return [
            'host' => (string) ($this->get('DB_HOST') ?: config('database.connections.mysql.host') ?: '127.0.0.1'),
            'port' => (string) ($this->get('DB_PORT') ?: config('database.connections.mysql.port') ?: '3306'),
            'database' => (string) ($this->get('DB_DATABASE') ?: config('database.connections.mysql.database') ?: ''),
            'username' => (string) ($this->get('DB_USERNAME') ?: config('database.connections.mysql.username') ?: ''),
            'password_set' => ($this->get('DB_PASSWORD') ?? '') !== '',
        ];
    }

    /**
     * Prova una connessione PDO con i parametri dati (non modifica .env).
     *
     * @param  array{host?:string,port?:int|string,database?:string,username?:string,password?:string|null}  $cfg
     */
    public function testDatabase(array $cfg): string
    {
        $host = trim((string) ($cfg['host'] ?? ''));
        $port = (int) ($cfg['port'] ?? 3306) ?: 3306;
        $db = trim((string) ($cfg['database'] ?? ''));
        $user = trim((string) ($cfg['username'] ?? ''));
        $pass = array_key_exists('password', $cfg) ? (string) ($cfg['password'] ?? '') : (string) ($this->get('DB_PASSWORD') ?? '');

        if ($host === '' || $db === '' || $user === '') {
            $fields = [];
            if ($host === '') { $fields['host'] = ['Obbligatorio']; }
            if ($db === '') { $fields['database'] = ['Obbligatorio']; }
            if ($user === '') { $fields['username'] = ['Obbligatorio']; }
            throw new ApiException('VALIDATION_ERROR', 'Host, database e username sono obbligatori', 422, ['fields' => $fields]);
        }

        try {
            $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host, $port, $db);
            $pdo = new \PDO($dsn, $user, $pass, [
                \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
                \PDO::ATTR_TIMEOUT => 5,
            ]);
            $tables = (int) $pdo->query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '.$pdo->quote($db))->fetchColumn();
            return "Connessione riuscita a {$db}@{$host}:{$port} ({$tables} tabelle).";
        } catch (\Throwable $e) {
            throw new ApiException('DB_CONNECTION_FAILED', 'Connessione database fallita: '.$e->getMessage(), 422);
        }
    }

    /**
     * Scrive DB_* su .env dopo un test riuscito. Password vuota = lascia invariata.
     *
     * @param  array{host:string,port?:int|string,database:string,username:string,password?:string|null}  $cfg
     * @return array{host:string,port:string,database:string,username:string,password_set:bool,message:string}
     */
    public function updateDatabase(array $cfg): array
    {
        $message = $this->testDatabase($cfg);
        $values = [
            'DB_CONNECTION' => 'mysql',
            'DB_HOST' => trim((string) $cfg['host']),
            'DB_PORT' => (string) ((int) ($cfg['port'] ?? 3306) ?: 3306),
            'DB_DATABASE' => trim((string) $cfg['database']),
            'DB_USERNAME' => trim((string) $cfg['username']),
        ];
        if (array_key_exists('password', $cfg) && $cfg['password'] !== null && $cfg['password'] !== '') {
            $values['DB_PASSWORD'] = (string) $cfg['password'];
        }
        $this->setMany($values);

        return $this->databaseConfig() + ['message' => $message.' File .env aggiornato: riavvia l\'API per applicare.'];
    }

    /** @return array<string, string> */
    private function readMap(): array
    {
        $path = $this->path();
        if (! File::exists($path)) {
            return [];
        }
        $map = [];
        foreach (preg_split("/\r\n|\n|\r/", File::get($path)) ?: [] as $line) {
            if ($line === '' || str_starts_with(ltrim($line), '#') || ! str_contains($line, '=')) {
                continue;
            }
            [$k, $v] = explode('=', $line, 2);
            $k = trim($k);
            $v = trim($v);
            if ((str_starts_with($v, '"') && str_ends_with($v, '"')) || (str_starts_with($v, "'") && str_ends_with($v, "'"))) {
                $v = substr($v, 1, -1);
                $v = str_replace(['\\"', "\\'", '\\\\', '\\n'], ['"', "'", '\\', "\n"], $v);
            }
            $map[$k] = $v;
        }
        return $map;
    }

    private function upsertLine(string $content, string $key, ?string $value): string
    {
        $line = $key.'='.$this->escape($value);
        $pattern = '/^'.preg_quote($key, '/').'=.*$/m';
        if (preg_match($pattern, $content)) {
            return preg_replace($pattern, $line, $content, 1) ?? $content;
        }
        return rtrim($content)."\n{$line}\n";
    }

    private function escape(?string $value): string
    {
        $value ??= '';
        if ($value === '') {
            return '';
        }
        if (preg_match('/[\s#"\'\\\\]/', $value)) {
            return '"'.str_replace(['\\', '"', "\n"], ['\\\\', '\\"', '\\n'], $value).'"';
        }
        return $value;
    }
}
