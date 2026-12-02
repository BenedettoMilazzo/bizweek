<?php

namespace App\Services\Builder;

use App\Exceptions\ApiException;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Validator;

/**
 * Validazione dei documenti del builder contro builder-schema.json (JSON Schema 2020-12, Fase 1)
 * + regole semantiche non esprimibili nello schema (id univoci, riferimenti a pagine esistenti).
 */
class BuilderSchemaService
{
    private ?Validator $validator = null;
    private ?array $schema = null;

    public function schema(): array
    {
        return $this->schema ??= json_decode(file_get_contents(database_path('schema/builder-schema.json')), true);
    }

    private function validator(): Validator
    {
        if (! $this->validator) {
            $this->validator = new Validator();
            $this->validator->setMaxErrors(20);
            $this->validator->resolver()->registerFile('https://schemas.insegna.site/builder/v1/site.schema.json', database_path('schema/builder-schema.json'));
        }
        return $this->validator;
    }

    /** @return array<int,string> errori (vuoto se valido) */
    public function errors(array $doc): array
    {
        $data = Doc::objectify($doc);
        $res = $this->validator()->validate($data, 'https://schemas.insegna.site/builder/v1/site.schema.json');
        $errors = [];
        if (! $res->isValid()) {
            foreach ((new ErrorFormatter())->format($res->error(), true) as $path => $msgs) {
                foreach ((array) $msgs as $m) { $errors[] = $path.': '.$m; }
            }
            return array_slice(array_values(array_unique($errors)), 0, 20);
        }
        // regole semantiche
        $ids = [];
        $pageIds = array_column($doc['pages'], 'id');
        $slugs = array_column($doc['pages'], 'slug');
        if (count($slugs) !== count(array_unique($slugs))) { $errors[] = '/pages: slug di pagina duplicati'; }
        $walk = function (array $nodes, string $path) use (&$walk, &$ids, &$errors, $pageIds) {
            foreach ($nodes as $i => $n) {
                if (isset($ids[$n['id']])) { $errors[] = "$path/$i: id nodo duplicato {$n['id']}"; }
                $ids[$n['id']] = true;
                array_walk_recursive($n, function ($v, $k) use (&$errors, $pageIds, $path, $i) {
                    if ($k === 'pageId' && ! in_array($v, $pageIds, true)) { $errors[] = "$path/$i: link a pagina inesistente $v"; }
                });
                if (! empty($n['children'])) { $walk($n['children'], "$path/$i/children"); }
            }
        };
        foreach ($doc['pages'] as $pi => $p) {
            if (isset($ids[$p['id']])) { $errors[] = "/pages/$pi: id pagina duplicato"; }
            $ids[$p['id']] = true;
            $walk($p['sections'], "/pages/$pi/sections");
        }
        return array_slice(array_values(array_unique($errors)), 0, 20);
    }

    public function assertValid(array $doc): void
    {
        $errors = $this->errors($doc);
        if ($errors) {
            throw new ApiException('INVALID_DOCUMENT', 'Il contenuto non rispetta lo schema del builder', 422, ['errors' => $errors]);
        }
    }

    /** Catalogo componenti per l'editor, derivato dallo schema (titolo, categoria, icona, schema props, default). */
    public function components(): array
    {
        $defs = $this->schema()['$defs'];
        $out = [];
        foreach ($defs as $key => $def) {
            if (! str_starts_with($key, 'cmp-')) { continue; }
            $type = substr($key, 4);
            $props = $def['properties']['props'];
            $out[] = [
                'type' => $type,
                'title' => $def['title'] ?? $type,
                'category' => $def['x-category'] ?? 'Altro',
                'icon' => $def['x-icon'] ?? 'square',
                'data_source' => $def['x-data-source'] ?? null,
                'accepts_children' => isset($def['properties']['children']),
                'children_type' => isset($def['properties']['children']) ? basename(str_replace('#/$defs/', '', $def['properties']['children']['items']['$ref'] ?? '')) : null,
                'root_only' => in_array($type, ['section', 'header', 'footer'], true),
                'bindable_props' => array_keys($def['properties']['bindings']['properties'] ?? []),
                'props_schema' => $props,
                'bindings_schema' => $def['properties']['bindings'] ?? null,
            ];
        }
        return $out;
    }
}
