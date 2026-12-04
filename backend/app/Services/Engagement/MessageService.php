<?php

namespace App\Services\Engagement;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessMessage;
use App\Models\BusinessMessageReply;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Conversazioni dei messaggi inviati alle attivita'.
 *  - user (attivita'): "Messaggi ricevuti" della propria attivita', risposta e stato;
 *  - piattaforma (backoffice): puo' rispondere a qualsiasi messaggio;
 *  - customer: vede i propri messaggi con le risposte ricevute e puo' replicare.
 */
class MessageService
{
    public function __construct(private Notifier $notify) {}

    /** Collega un messaggio appena inviato dalla scheda pubblica al cliente autenticato. */
    public function linkSender(int $messageId, ?User $user): void
    {
        if ($user && $user->accessLevel() === \App\Support\Access\AccessLevel::CUSTOMER) {
            BusinessMessage::withoutGlobalScopes()->where('id', $messageId)->whereNull('user_id')->update(['user_id' => $user->id]);
        }
    }

    // ---------------- attivita'
    public function businessList(Business $b, array $p)
    {
        $q = BusinessMessage::withoutGlobalScopes()->where('business_id', $b->id)
            ->withCount(['replies', 'replies as unread_customer_replies' => fn ($r) => $r->where('sender_type', 'customer')->whereNull('read_at')])
            ->withMax('replies as last_reply_at', 'created_at')
            ->orderByDesc('id');
        if (! empty($p['status'])) {
            $q->where('status', $p['status']);
        }
        if (! empty($p['q'])) {
            $like = '%'.addcslashes((string) $p['q'], '%_\\').'%';
            $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('subject', 'like', $like)->orWhere('body', 'like', $like));
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 20)));
    }

    public function businessThread(Business $b, int $id): array
    {
        $m = $this->findForBusiness($b, $id);
        if ($m->status === 'new') {
            $m->update(['status' => 'read']);
        }
        BusinessMessageReply::where('message_id', $m->id)->where('sender_type', 'customer')->whereNull('read_at')->update(['read_at' => now()]);
        return $this->thread($m->fresh());
    }

    public function setStatus(Business $b, int $id, string $status): BusinessMessage
    {
        $m = $this->findForBusiness($b, $id);
        $m->update(['status' => $status]);
        return $m;
    }

    public function reply(Business $b, int $id, User $by, string $body, string $senderType = 'business'): array
    {
        $m = $this->findForBusiness($b, $id);
        if ($m->status === 'spam') {
            throw ApiException::conflict('MESSAGE_SPAM', 'Il messaggio e\' segnato come spam: cambia stato per rispondere');
        }
        DB::transaction(function () use ($m, $by, $body, $senderType) {
            BusinessMessageReply::create(['message_id' => $m->id, 'user_id' => $by->id, 'sender_type' => $senderType, 'body' => $body]);
            BusinessMessageReply::where('message_id', $m->id)->where('sender_type', 'customer')->whereNull('read_at')->update(['read_at' => now()]);
            if (in_array($m->status, ['new', 'archived'], true)) {
                $m->update(['status' => 'read']);
            } else {
                $m->touch();
            }
        });
        if ($m->user_id) {
            $title = $senderType === 'platform' ? 'Nuova risposta dalla piattaforma' : 'Nuova risposta da '.$b->name;
            $this->notify->user(User::find($m->user_id), 'message_reply', $title, ['path' => '/admin/cliente/messaggi', 'message_id' => $m->id]);
        }
        return $this->thread($m->fresh());
    }

    private function findForBusiness(Business $b, int $id): BusinessMessage
    {
        $m = BusinessMessage::withoutGlobalScopes()->where('business_id', $b->id)->find($id);
        if (! $m) {
            throw ApiException::notFound('Messaggio');
        }
        return $m;
    }

    // ---------------- cliente
    public function customerList(User $u, array $p)
    {
        $q = BusinessMessage::withoutGlobalScopes()->where('user_id', $u->id)
            ->with('business:id,name,slug')
            ->withCount(['replies', 'replies as unread_replies' => fn ($r) => $r->where('sender_type', '!=', 'customer')->whereNull('read_at')])
            ->withMax('replies as last_reply_at', 'created_at')
            ->orderByDesc('updated_at')->orderByDesc('id');
        if (! empty($p['unread'])) {
            $q->whereHas('replies', fn ($r) => $r->where('sender_type', '!=', 'customer')->whereNull('read_at'));
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 20)));
    }

    public function customerThread(User $u, int $id): array
    {
        $m = $this->findForCustomer($u, $id);
        BusinessMessageReply::where('message_id', $m->id)->where('sender_type', '!=', 'customer')->whereNull('read_at')->update(['read_at' => now()]);
        return $this->thread($m->fresh());
    }

    public function customerReply(User $u, int $id, string $body): array
    {
        $m = $this->findForCustomer($u, $id);
        if (in_array($m->status, ['spam'], true)) {
            throw ApiException::conflict('MESSAGE_CLOSED', 'La conversazione e\' chiusa');
        }
        DB::transaction(function () use ($m, $u, $body) {
            BusinessMessageReply::create(['message_id' => $m->id, 'user_id' => $u->id, 'sender_type' => 'customer', 'body' => $body]);
            $m->update(['status' => 'new']);
        });
        $b = Business::find($m->business_id);
        if ($b) {
            $this->notify->businessMembers($b, 'business.messages.manage', 'message_received', 'Nuova risposta da '.$u->full_name, ['path' => '/admin/messaggi', 'message_id' => $m->id]);
        }
        return $this->thread($m->fresh());
    }

    private function findForCustomer(User $u, int $id): BusinessMessage
    {
        $m = BusinessMessage::withoutGlobalScopes()->where('user_id', $u->id)->find($id);
        if (! $m) {
            throw ApiException::notFound('Messaggio');
        }
        return $m;
    }

    public function unreadForCustomer(User $u): int
    {
        return BusinessMessageReply::whereIn('message_id', BusinessMessage::withoutGlobalScopes()->where('user_id', $u->id)->select('id'))
            ->where('sender_type', '!=', 'customer')->whereNull('read_at')->count();
    }

    private function thread(BusinessMessage $m): array
    {
        $m->load(['replies.author:id,first_name,last_name', 'business:id,name,slug']);
        return [
            'id' => $m->id, 'business' => $m->business ? ['id' => $m->business->id, 'name' => $m->business->name, 'slug' => $m->business->slug] : null,
            'name' => $m->name, 'email' => $m->email, 'phone' => $m->phone, 'subject' => $m->subject, 'body' => $m->body,
            'status' => $m->status, 'is_customer' => (bool) $m->user_id, 'created_at' => $m->created_at, 'updated_at' => $m->updated_at,
            'replies' => $m->replies->map(fn (BusinessMessageReply $r) => [
                'id' => $r->id, 'sender_type' => $r->sender_type, 'body' => $r->body, 'read_at' => $r->read_at, 'created_at' => $r->created_at,
                'author' => $r->sender_type === 'customer' ? $m->name : ($r->sender_type === 'platform' ? 'Staff piattaforma' : ($m->business->name ?? 'Attivita\'')),
            ])->values(),
        ];
    }
}
