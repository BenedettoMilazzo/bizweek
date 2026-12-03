<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessInvitation;
use App\Models\BusinessUser;
use App\Models\Role;
use App\Models\User;
use App\Notifications\BusinessInvitationNotification;
use App\Services\Billing\FeatureGate;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

class TeamService
{
    public function __construct(private FeatureGate $gate) {}

    public function members(Business $b)
    {
        return BusinessUser::with(['user:id,first_name,last_name,email', 'role:id,name,label'])->where('business_id', $b->id)->get()
            ->map(fn ($m) => ['user_id' => $m->user_id, 'name' => $m->user?->full_name, 'email' => $m->user?->email, 'role' => $m->role?->name, 'extra_permissions' => $m->extra_permissions, 'accepted_at' => $m->accepted_at]);
    }

    public function invite(Business $b, string $email, string $role, User $by): array
    {
        $count = BusinessUser::where('business_id', $b->id)->count() + BusinessInvitation::where('business_id', $b->id)->whereNull('accepted_at')->where('expires_at', '>', now())->count();
        $this->gate->ensureWithinLimit($b, 'team.members.max', $count);
        $token = Str::random(48);
        $inv = BusinessInvitation::create([
            'business_id' => $b->id, 'email' => Str::lower($email), 'role_id' => Role::where('name', $role)->value('id'),
            'token_hash' => hash('sha256', $token), 'invited_by' => $by->id, 'expires_at' => now()->addDays(7),
        ]);
        Notification::route('mail', $inv->email)->notify(new BusinessInvitationNotification($b->name, $token));
        return ['id' => $inv->id, 'email' => $inv->email, 'expires_at' => $inv->expires_at];
    }

    public function accept(string $token, User $user): array
    {
        $inv = BusinessInvitation::where('token_hash', hash('sha256', $token))->whereNull('accepted_at')->where('expires_at', '>', now())->first();
        if (! $inv || Str::lower($user->email) !== $inv->email) {
            throw new ApiException('INVALID_INVITATION', 'Invito non valido o scaduto', 422);
        }
        BusinessUser::firstOrCreate(['business_id' => $inv->business_id, 'user_id' => $user->id], ['role_id' => $inv->role_id, 'invited_by' => $inv->invited_by, 'accepted_at' => now()]);
        $inv->update(['accepted_at' => now()]);
        // un cliente che entra nel team di un'attivita' passa al livello "user"
        app(\App\Services\Access\AccountLevelService::class)->promoteToUser($user);
        return ['business_id' => $inv->business_id];
    }

    public function updatePermissions(Business $b, int $userId, array $extra): array
    {
        $m = BusinessUser::with('role')->where('business_id', $b->id)->where('user_id', $userId)->firstOrFail();
        if ($m->role->name === 'business_owner') {
            throw new ApiException('FORBIDDEN', 'I permessi del titolare non sono modificabili', 403);
        }
        $m->update(['extra_permissions' => ['grant' => array_values($extra['grant'] ?? []), 'deny' => array_values($extra['deny'] ?? [])]]);
        return $m->only(['user_id', 'extra_permissions']);
    }

    public function remove(Business $b, int $userId): void
    {
        $m = BusinessUser::with('role')->where('business_id', $b->id)->where('user_id', $userId)->firstOrFail();
        if ($m->role->name === 'business_owner') {
            throw new ApiException('FORBIDDEN', 'Il titolare non puo\' essere rimosso', 403);
        }
        $m->delete();
    }
}
