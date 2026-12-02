<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\Admin\AdminService;
use App\Services\Admin\RoleService;
use App\Services\Settings\IntegrationsService;
use App\Services\Settings\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** Impostazioni di piattaforma, prove delle integrazioni, ruoli e permessi, utenti staff. */
class AdminSettingsController extends Controller
{
    public function __construct(private SettingsService $settings, private IntegrationsService $integrations, private RoleService $roles, private AdminService $admin) {}

    public function index()
    {
        return ApiResponse::ok($this->settings->forAdmin());
    }

    public function update(Request $r)
    {
        $data = $r->validate(['values' => 'required_without_all:items,clear|array', 'clear' => 'sometimes|array', 'clear.*' => 'string',
            'items' => 'sometimes|array', 'items.*.key' => 'required_with:items|string', 'items.*.value' => 'present']);
        $values = $data['values'] ?? collect($data['items'] ?? [])->mapWithKeys(fn ($i) => [$i['key'] => $i['value']])->all();
        return ApiResponse::ok($this->settings->update($values, $data['clear'] ?? [], $r->user()));
    }

    public function upload(Request $r)
    {
        $data = $r->validate(['key' => 'required|string', 'file' => 'required|file|max:2048|mimes:png,jpg,jpeg,webp,svg,ico']);
        return ApiResponse::ok($this->settings->upload($data['key'], $r->file('file'), $r->user()));
    }

    public function uploadPartner(Request $r)
    {
        $data = $r->validate(['file' => 'required|file|max:4096|mimes:png,jpg,jpeg,webp,svg']);
        $path = $data['file']->storePublicly('partners', 'public');

        return ApiResponse::ok(['url' => \Illuminate\Support\Facades\Storage::disk('public')->url($path), 'value' => $path]);
    }

    public function test(Request $r, string $channel)
    {
        return ApiResponse::ok(['message' => $this->integrations->test($channel, $r->user())]);
    }

    // ---------- ruoli e permessi ----------
    public function roles() { return ApiResponse::ok($this->roles->list()); }

    public function permissions() { return ApiResponse::ok($this->roles->permissions()); }

    public function storeRole(Request $r)
    {
        $data = $r->validate(['label' => 'required|string|max:100', 'name' => ['nullable', 'regex:/^[a-z][a-z0-9_]{2,63}$/'], 'description' => 'nullable|string|max:255',
            'permissions' => 'array', 'permissions.*' => 'string|exists:permissions,name']);
        $this->roles->create($data);
        return ApiResponse::created($this->roles->list());
    }

    public function updateRole(Request $r, int $roleId)
    {
        $data = $r->validate(['label' => 'sometimes|string|max:100', 'description' => 'sometimes|nullable|string|max:255', 'permissions' => 'sometimes|array', 'permissions.*' => 'string|exists:permissions,name']);
        $this->roles->update($roleId, $data);
        return ApiResponse::ok($this->roles->list());
    }

    public function destroyRole(int $roleId)
    {
        $this->roles->delete($roleId);
        return ApiResponse::ok($this->roles->list());
    }

    // ---------- utenti ----------
    public function storeUser(Request $r)
    {
        $data = $r->validate([
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => 'required|email:strict|max:191|unique:users,email',
            'phone' => 'nullable|string|max:30',
            'mobile' => 'nullable|string|max:30',
            'pec' => 'nullable|email|max:191',
            'password' => 'nullable|string|min:8|max:100',
            'status' => 'sometimes|in:active,suspended,pending',
            'platform_roles' => 'array|max:1',
            'platform_roles.*' => 'string|in:admin,user,editor,customer|exists:roles,name',
            'send_invite' => 'boolean',
        ]);
        if (empty($data['password']) && empty($data['send_invite'])) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'password' => ['Imposta una password oppure invia l\'invito email.'],
            ]);
        }

        return ApiResponse::created($this->admin->createUser($data, $r->user()));
    }

    public function destroyUser(Request $r, int $userId)
    {
        $this->admin->deleteUser($userId, $r->user());

        return ApiResponse::ok(null);
    }

    public function bulkDestroyUsers(Request $r)
    {
        $data = $r->validate(['ids' => 'required|array|min:1|max:200', 'ids.*' => 'integer']);

        return ApiResponse::ok($this->admin->bulkDeleteUsers($data['ids'], $r->user()));
    }
}
