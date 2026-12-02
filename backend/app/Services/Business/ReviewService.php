<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessReview;
use App\Models\Report;
use App\Models\User;
use App\Services\Billing\FeatureGate;

class ReviewService
{
    public function __construct(private FeatureGate $gate, private BusinessService $businesses, private \App\Services\Settings\SettingsService $settings, private \App\Services\Settings\StaffNotifier $notifier) {}

    /** Parole vietate (Impostazioni > Moderazione) trovate nel testo. */
    public function bannedWordsIn(string $text): array
    {
        $words = array_filter(array_map('trim', (array) $this->settings->get('reviews.banned_words')));
        return array_values(array_filter($words, fn ($w) => preg_match('/(?<![\p{L}\p{N}])'.preg_quote(mb_strtolower($w), '/').'(?![\p{L}\p{N}])/u', mb_strtolower($text))));
    }

    public function publicList(Business $b, int $perPage = 10)
    {
        return BusinessReview::withoutGlobalScopes()->where('business_id', $b->id)->where('status', 'approved')
            ->latest('published_at')->paginate($perPage, ['id', 'author_name', 'rating', 'title', 'body', 'reply_body', 'replied_at', 'published_at']);
    }

    /** Recensione di un utente registrato: entra in moderazione (pending). Una sola recensione per utente/attivita'. */
    public function submit(Business $b, User $user, array $data, string $ip): BusinessReview
    {
        if ($b->status !== 'published') {
            throw ApiException::notFound('Attivita\'');
        }
        if ($b->members()->where('user_id', $user->id)->exists()) {
            throw new ApiException('FORBIDDEN', 'Non puoi recensire la tua attivita\'', 403);
        }
        if (BusinessReview::withoutGlobalScopes()->where('business_id', $b->id)->where('user_id', $user->id)->exists()) {
            throw ApiException::conflict('ALREADY_REVIEWED', 'Hai gia\' recensito questa attivita\'');
        }
        // approvazione automatica (Impostazioni > Moderazione) solo con email verificata e senza parole vietate
        $auto = $this->settings->bool('reviews.auto_approve') && $user->email_verified_at && ! $this->bannedWordsIn(($data['title'] ?? '').' '.$data['body']);
        $review = BusinessReview::create([
            'business_id' => $b->id,
            'user_id' => $user->id,
            'author_name' => $user->first_name.' '.mb_substr($user->last_name, 0, 1).'.',
            'author_email' => $user->email,
            'rating' => $data['rating'],
            'title' => $data['title'] ?? null,
            'body' => $data['body'],
            'status' => $auto ? 'approved' : 'pending',
            'published_at' => $auto ? now() : null,
            'email_verified_at' => $user->email_verified_at,
            'ip_hash' => hash('sha256', $ip.config('app.key')),
        ]);
        if ($auto) {
            $this->businesses->recalcRating($b->id);
        } else {
            $this->notifier->notify('review_pending', 'Nuova recensione da moderare', $b->name.': '.$data['rating'].'/5', '/admin/moderazione');
        }
        return $review;
    }

    public function ownerList(Business $b, ?string $status)
    {
        return BusinessReview::where('business_id', $b->id)->when($status, fn ($q) => $q->where('status', $status))->latest()->paginate(20);
    }

    public function reply(Business $b, int $reviewId, string $body, User $by): BusinessReview
    {
        $this->gate->ensureEnabled($b, 'reviews.reply');
        $r = BusinessReview::where('business_id', $b->id)->where('status', 'approved')->findOrFail($reviewId);
        $r->update(['reply_body' => $body, 'replied_at' => now(), 'replied_by' => $by->id]);
        $b->touch();
        return $r;
    }

    public function report(Business $b, int $reviewId, string $reason, ?string $message, User $by): Report
    {
        $r = BusinessReview::where('business_id', $b->id)->findOrFail($reviewId);
        return Report::create(['reportable_type' => 'business_review', 'reportable_id' => $r->id, 'reporter_user_id' => $by->id, 'reason' => $reason, 'message' => $message]);
    }

    public function moderate(BusinessReview $r, string $status, ?string $note): BusinessReview
    {
        $r->update(['status' => $status, 'moderation_note' => $note, 'published_at' => $status === 'approved' ? ($r->published_at ?? now()) : $r->published_at]);
        $this->businesses->recalcRating($r->business_id);
        return $r;
    }
}
