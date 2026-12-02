<?php

namespace App\Services\Business;

use Illuminate\Support\Str;

class SlugService
{
    /** Genera uno slug univoco per la tabella/colonna indicata, aggiungendo -2, -3... se necessario. */
    public function unique(string $source, string $modelClass, string $column = 'slug', ?int $ignoreId = null, int $max = 180, array $scope = []): string
    {
        $base = Str::limit(Str::slug($source, '-', 'it'), $max, '') ?: 'attivita';
        $slug = $base;
        $i = 2;
        while ($modelClass::withoutGlobalScopes()->where($column, $slug)->where($scope)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->when(method_exists($modelClass, 'bootSoftDeletes'), fn ($q) => $q->withTrashed())->exists()) {
            $slug = $base.'-'.$i++;
        }
        return $slug;
    }
}
