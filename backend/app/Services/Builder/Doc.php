<?php

namespace App\Services\Builder;

/** Utility per i documenti del builder: in PHP un oggetto vuoto {} diventa [] dopo json_decode(..., true). */
class Doc
{
    private const OBJECT_KEYS = ['props', 'styles', 'desktop', 'tablet', 'mobile', 'visibility', 'bindings', 'settings', 'seo', 'colors', 'typography',
        'margin', 'padding', 'background', 'analytics', 'border', 'theme', 'website', 'span', 'columns', 'height', 'link', 'primaryButton', 'secondaryButton', 'button', 'source', 'media'];

    /** Restituisce una struttura stdClass/array fedele allo schema (oggetti vuoti come {}). */
    public static function objectify(mixed $v, ?string $key = null): mixed
    {
        if (! is_array($v)) {
            return $v;
        }
        if ($v === []) {
            return in_array($key, self::OBJECT_KEYS, true) ? new \stdClass() : [];
        }
        if (array_is_list($v)) {
            return array_map(fn ($x) => self::objectify($x), $v);
        }
        $o = new \stdClass();
        foreach ($v as $k => $x) {
            $o->{$k} = self::objectify($x, (string) $k);
        }
        return $o;
    }

    public static function json(array $doc): string
    {
        return json_encode(self::objectify($doc), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    public static function toArray(mixed $v): array
    {
        return json_decode(json_encode($v), true);
    }

    /** Rigenera tutti gli id dei nodi (n_xxx) mantenendo coerenti i riferimenti pageId/headerNodeId/footerNodeId. */
    public static function reId(array $structure): array
    {
        $map = [];
        $json = json_encode($structure);
        preg_match_all('/"id":"(n_[A-Za-z0-9]{6,32})"/', $json, $m);
        foreach (array_unique($m[1]) as $old) {
            $map[$old] = 'n_'.\Illuminate\Support\Str::random(10);
            $map[$old] = preg_replace('/[^A-Za-z0-9_]/', 'x', $map[$old]);
        }
        $json = preg_replace_callback('/"(n_[A-Za-z0-9]{6,32})"/', fn ($x) => '"'.($map[$x[1]] ?? $x[1]).'"', $json);
        return json_decode($json, true);
    }
}
