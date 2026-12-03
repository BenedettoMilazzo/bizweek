<?php

namespace App\Services\Engagement;

use App\Models\Business;
use App\Models\User;
use App\Notifications\SimpleNotification;
use Illuminate\Support\Facades\Notification;

/** Notifiche in-app (solo canale database: nessuna email/SMS verso utenti reali). */
class Notifier
{
    /** Membri dell'attivita' (titolare + collaboratori) che hanno il permesso indicato. */
    public function businessMembers(Business $b, string $permission, string $type, string $title, array $data = []): void
    {
        $members = \App\Models\BusinessUser::with(['user', 'role.permissions'])->where('business_id', $b->id)->whereNotNull('accepted_at')->get()
            ->filter(fn ($m) => $m->user && in_array($permission, \App\Support\Tenancy\TenantContext::effectivePermissions($m), true))
            ->map(fn ($m) => $m->user);
        if ($members->isNotEmpty()) {
            Notification::send($members, new SimpleNotification($type, $title, $data + ['business_id' => $b->id]));
        }
    }

    public function user(?User $u, string $type, string $title, array $data = []): void
    {
        if ($u) {
            $u->notify(new SimpleNotification($type, $title, $data));
        }
    }

    /** @param iterable<User> $users */
    public function users(iterable $users, string $type, string $title, array $data = []): void
    {
        $list = collect($users)->filter();
        if ($list->isNotEmpty()) {
            Notification::send($list, new SimpleNotification($type, $title, $data));
        }
    }
}
