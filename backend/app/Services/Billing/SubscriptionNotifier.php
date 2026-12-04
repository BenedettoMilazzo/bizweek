<?php

namespace App\Services\Billing;

use App\Models\Business;
use App\Models\BusinessUser;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\User;
use App\Notifications\SubscriptionActivatedNotification;
use App\Services\Access\AccountLevelService;
use App\Services\Settings\StaffNotifier;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Email utente + staff e allineamento titolare quando un abbonamento viene creato/attivato.
 */
class SubscriptionNotifier
{
    public function __construct(private StaffNotifier $staff) {}

    /**
     * Notifica utente e piattaforma; associa l'attivita' all'utente dell'abbonamento.
     */
    public function onSubscriptionReady(Subscription $sub, ?User $actor = null): void
    {
        $sub->loadMissing(['plan:id,code,name', 'price:id,billing_interval', 'business:id,name', 'user:id,first_name,last_name,email']);
        $b = $sub->business;
        if (! $b) {
            return;
        }

        $userId = $sub->user_id ? (int) $sub->user_id : null;
        if ($userId) {
            $this->ensureBusinessOwner($b, $userId, $actor);
        }

        $user = $sub->user ?: ($userId ? User::find($userId) : null);
        $planName = $sub->plan?->name ?: ($sub->plan?->code ?: 'Piano');
        $interval = $sub->price?->billing_interval;
        $status = (string) $sub->status;

        if ($user) {
            try {
                $user->notify(new SubscriptionActivatedNotification(
                    (string) $b->name,
                    (string) $planName,
                    $status,
                    $interval
                ));
            } catch (\Throwable $e) {
                Log::warning('Email abbonamento all\'utente non inviata: '.$e->getMessage());
            }
        }

        $pending = $status === 'incomplete';
        $this->staff->notify(
            'subscription_started',
            $pending ? 'Richiesta abbonamento' : 'Nuovo abbonamento',
            sprintf(
                'Attivita\' #%d (%s) — piano %s%s — utente %s — stato %s',
                $b->id,
                $b->name,
                $planName,
                $interval ? ' ('.$interval.')' : '',
                $user?->email ?: ('#'.($userId ?: '?')),
                $status
            ),
            '/admin/abbonamenti'
        );
    }

    /** Garantisce che l'utente sia business_owner dell'attivita' (e ruolo piattaforma user). */
    public function ensureBusinessOwner(Business $b, int $userId, ?User $actor = null): void
    {
        $user = User::with('roles')->find($userId);
        if (! $user || ($user->status ?? 'active') !== 'active') {
            return;
        }

        $ownerRoleId = (int) Role::where('name', 'business_owner')->value('id');
        $editorRoleId = (int) Role::where('name', 'business_editor')->value('id');
        if (! $ownerRoleId || ! $editorRoleId) {
            return;
        }

        try {
            DB::transaction(function () use ($b, $user, $userId, $actor, $ownerRoleId, $editorRoleId) {
                app(AccountLevelService::class)->promoteToUser($user);

                BusinessUser::where('business_id', $b->id)->where('role_id', $ownerRoleId)
                    ->where('user_id', '!=', $userId)
                    ->update(['role_id' => $editorRoleId]);

                $m = BusinessUser::firstOrNew(['business_id' => $b->id, 'user_id' => $userId]);
                $m->role_id = $ownerRoleId;
                if (! $m->accepted_at) {
                    $m->accepted_at = now();
                }
                if (! $m->exists && ! $m->invited_by && $actor) {
                    $m->invited_by = $actor->id;
                }
                $m->save();

                $settings = $b->settings ?? [];
                $display = trim(($user->first_name ?? '').' '.($user->last_name ?? ''));
                if ($display !== '' && empty($settings['owner_name'])) {
                    $settings['owner_name'] = $display;
                    $b->settings = $settings;
                    $b->save();
                }
            });
        } catch (\Throwable $e) {
            Log::warning('Associazione titolare da abbonamento non riuscita: '.$e->getMessage(), [
                'business_id' => $b->id,
                'user_id' => $userId,
            ]);
        }
    }
}
