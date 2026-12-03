<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\Access\SectionAccessService;
use App\Support\Access\AdminSections;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** Backoffice > Accessi editor (solo livello admin): voci di sidebar abilitate per ruolo editor e per singolo editor. */
class EditorAccessController extends Controller
{
    public function __construct(private SectionAccessService $access) {}

    public function index() { return ApiResponse::ok($this->access->overview()); }

    public function updateRole(Request $r, int $roleId)
    {
        $data = $r->validate(['sections' => 'required|array', 'sections.*' => 'boolean']);
        $this->assertKeys($data['sections']);
        return ApiResponse::ok($this->access->updateRole($roleId, $data['sections'], $r->user()));
    }

    public function updateUser(Request $r, int $userId)
    {
        $data = $r->validate(['overrides' => 'present|array', 'overrides.*' => 'nullable|boolean']);
        $this->assertKeys($data['overrides']);
        return ApiResponse::ok($this->access->updateUser($userId, $data['overrides'], $r->user()));
    }

    private function assertKeys(array $map): void
    {
        $unknown = array_values(array_diff(array_keys($map), AdminSections::keys()));
        $reserved = array_values(array_filter(array_keys($map), fn ($k) => AdminSections::isAdminOnly($k)));
        if ($unknown) {
            throw new \App\Exceptions\ApiException('VALIDATION_ERROR', 'Voce di sidebar sconosciuta', 422, ['fields' => ['sections' => ['Voci sconosciute: '.implode(', ', $unknown)]]]);
        }
        if ($reserved) {
            throw new \App\Exceptions\ApiException('VALIDATION_ERROR', 'Voce riservata all\'admin', 422, ['fields' => ['sections' => ['Utenti e Impostazioni sono riservate all\'admin e non si possono delegare: '.implode(', ', $reserved)]]]);
        }
    }
}
