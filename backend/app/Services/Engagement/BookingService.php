<?php

namespace App\Services\Engagement;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessBooking;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Prenotazioni dell'attivita' (area "user" e scheda attivita' nel backoffice). */
class BookingService
{
    public const FIELDS = ['customer_name', 'customer_email', 'customer_phone', 'service', 'starts_at', 'ends_at', 'party_size', 'status', 'notes'];

    public const DEFAULT_AVAILABILITY = [
        'enabled' => false,
        'mode' => 'request',
        'intro' => '',
        'confirm_message' => '',
        'slot_minutes' => 60,
        'capacity_per_slot' => 1,
        'max_party_size' => 20,
        'require_party_size' => null,
        'max_days_ahead' => 60,
        'lead_hours' => 2,
        'weekdays' => [1, 2, 3, 4, 5],
        'windows' => [
            ['start' => '12:00', 'end' => '15:00'],
            ['start' => '19:00', 'end' => '23:00'],
        ],
    ];

    public function list(Business $b, array $p)
    {
        $q = BusinessBooking::withoutGlobalScopes()->where('business_id', $b->id)->orderBy('starts_at');
        if (! empty($p['from'])) {
            $q->where('starts_at', '>=', Carbon::parse($p['from'])->startOfDay());
        }
        if (! empty($p['to'])) {
            $q->where('starts_at', '<=', Carbon::parse($p['to'])->endOfDay());
        }
        if (! empty($p['status'])) {
            $q->where('status', $p['status']);
        }
        return $q->limit(1000)->get();
    }

    public function create(Business $b, array $data, User $by, string $source = 'manual'): BusinessBooking
    {
        $data = $this->normalize($data);
        return BusinessBooking::withoutGlobalScopes()->create(array_intersect_key($data, array_flip(self::FIELDS)) + [
            'business_id' => $b->id, 'source' => $source, 'created_by' => $by->id, 'status' => $data['status'] ?? 'confirmed',
        ]);
    }

    public function update(Business $b, int $id, array $data): BusinessBooking
    {
        $bk = $this->find($b, $id);
        $bk->update(array_intersect_key($this->normalize($data), array_flip(self::FIELDS)));
        return $bk->fresh();
    }

    public function delete(Business $b, int $id): void
    {
        $this->find($b, $id)->delete();
    }

    /** Config disponibilita' (defaults + settings.bookings). */
    public function availabilityConfig(Business $b): array
    {
        $raw = (array) (($b->settings ?? [])['bookings'] ?? []);
        $cfg = array_merge(self::DEFAULT_AVAILABILITY, $raw);

        $cfg['enabled'] = (bool) ($cfg['enabled'] ?? false);
        $cfg['mode'] = in_array($cfg['mode'] ?? '', ['request', 'calendar'], true) ? $cfg['mode'] : 'request';
        $cfg['intro'] = (string) ($cfg['intro'] ?? '');
        $cfg['confirm_message'] = (string) ($cfg['confirm_message'] ?? '');
        $cfg['slot_minutes'] = in_array((int) ($cfg['slot_minutes'] ?? 60), [30, 60], true) ? (int) $cfg['slot_minutes'] : 60;
        $cfg['capacity_per_slot'] = max(1, min(500, (int) ($cfg['capacity_per_slot'] ?? 1)));
        $cfg['max_party_size'] = max(1, min(200, (int) ($cfg['max_party_size'] ?? 20)));
        $cfg['max_days_ahead'] = max(1, min(365, (int) ($cfg['max_days_ahead'] ?? 60)));
        $cfg['lead_hours'] = max(0, min(168, (int) ($cfg['lead_hours'] ?? 2)));

        if (array_key_exists('require_party_size', $raw) && $raw['require_party_size'] !== null) {
            $cfg['require_party_size'] = (bool) $raw['require_party_size'];
        } else {
            $cfg['require_party_size'] = null;
        }

        $weekdays = array_values(array_unique(array_map('intval', (array) ($cfg['weekdays'] ?? [1, 2, 3, 4, 5]))));
        $weekdays = array_values(array_filter($weekdays, fn ($d) => $d >= 1 && $d <= 7));
        $cfg['weekdays'] = $weekdays ?: [1, 2, 3, 4, 5];

        $windows = [];
        foreach ((array) ($cfg['windows'] ?? []) as $w) {
            $start = $this->normalizeHm($w['start'] ?? null);
            $end = $this->normalizeHm($w['end'] ?? null);
            if ($start && $end && $start < $end) {
                $windows[] = ['start' => $start, 'end' => $end];
            }
        }
        $cfg['windows'] = $windows ?: self::DEFAULT_AVAILABILITY['windows'];

        return $cfg;
    }

    /**
     * Slot disponibili nel range [from, to] (date Y-m-d).
     * @return array{days: array<string, list<array{start: string, end: string, remaining: int}>>, config: array}
     */
    public function availableSlots(Business $b, string $from, string $to): array
    {
        $cfg = $this->availabilityConfig($b);
        $public = $this->publicConfig($cfg);
        $public['require_party_size'] = $this->requiresPartySize($b, $cfg);
        // Genera sempre gli slot dal calendario (anche se l'agenda non e' "attiva"):
        // la scheda pubblica mostra giorno/orario; createPublic decide se accettare.

        $fromDay = Carbon::parse($from)->startOfDay();
        $toDay = Carbon::parse($to)->endOfDay();
        if ($toDay->lt($fromDay)) {
            throw new ApiException('VALIDATION_ERROR', 'Intervallo date non valido', 422, ['fields' => ['to' => ['Deve essere dopo from']]]);
        }

        $horizon = now()->startOfDay()->addDays($cfg['max_days_ahead'])->endOfDay();
        if ($toDay->gt($horizon)) {
            $toDay = $horizon->copy();
        }
        $earliest = now()->addHours($cfg['lead_hours']);

        $bookings = BusinessBooking::withoutGlobalScopes()
            ->where('business_id', $b->id)
            ->whereIn('status', ['pending', 'confirmed'])
            ->where('starts_at', '<=', $toDay)
            ->where(function ($q) use ($fromDay) {
                $q->whereNull('ends_at')->orWhere('ends_at', '>', $fromDay);
            })
            ->get(['starts_at', 'ends_at', 'party_size']);

        $days = [];
        $cursor = $fromDay->copy();
        $slotMin = $cfg['slot_minutes'];
        $capacity = $cfg['capacity_per_slot'];
        $weekdays = $cfg['weekdays'];

        while ($cursor->lte($toDay)) {
            $iso = $cursor->dayOfWeekIso; // 1=Mon .. 7=Sun
            $key = $cursor->toDateString();
            $slots = [];

            if (in_array($iso, $weekdays, true)) {
                foreach ($cfg['windows'] as $w) {
                    [$sh, $sm] = array_map('intval', explode(':', $w['start']));
                    [$eh, $em] = array_map('intval', explode(':', $w['end']));
                    $slotStart = $cursor->copy()->setTime($sh, $sm, 0);
                    $windowEnd = $cursor->copy()->setTime($eh, $em, 0);

                    while ($slotStart->copy()->addMinutes($slotMin)->lte($windowEnd)) {
                        $slotEnd = $slotStart->copy()->addMinutes($slotMin);
                        if ($slotStart->gte($earliest)) {
                            $used = 0;
                            foreach ($bookings as $bk) {
                                $bkStart = Carbon::parse($bk->starts_at);
                                $bkEnd = $bk->ends_at ? Carbon::parse($bk->ends_at) : $bkStart->copy()->addMinutes($slotMin);
                                if ($bkStart->lt($slotEnd) && $bkEnd->gt($slotStart)) {
                                    $used++;
                                }
                            }
                            $remaining = max(0, $capacity - $used);
                            if ($remaining > 0) {
                                $slots[] = [
                                    'start' => $slotStart->toIso8601String(),
                                    'end' => $slotEnd->toIso8601String(),
                                    'remaining' => $remaining,
                                ];
                            }
                        }
                        $slotStart->addMinutes($slotMin);
                    }
                }
            }

            if ($slots) {
                $days[$key] = $slots;
            }
            $cursor->addDay();
        }

        return ['days' => $days ?: new \stdClass(), 'config' => $public];
    }

    /** Prenotazione pubblica: valida slot libero in transazione, status pending, source portal. */
    public function createPublic(Business $b, array $data): BusinessBooking
    {
        $cfg = $this->availabilityConfig($b);
        if (! $cfg['enabled']) {
            throw new ApiException('BOOKINGS_DISABLED', 'Le prenotazioni non sono attive per questa attivita\'', 422);
        }

        $requireParty = $this->requiresPartySize($b, $cfg);
        foreach (['customer_name', 'customer_email', 'starts_at'] as $k) {
            if (empty($data[$k])) {
                throw new ApiException('VALIDATION_ERROR', 'Dati incompleti', 422, ['fields' => [$k => ['Obbligatorio']]]);
            }
        }
        if ($requireParty && empty($data['party_size'])) {
            throw new ApiException('VALIDATION_ERROR', 'Indica il numero di persone', 422, ['fields' => ['party_size' => ['Obbligatorio']]]);
        }
        if (! empty($data['party_size']) && ((int) $data['party_size'] < 1 || (int) $data['party_size'] > $cfg['max_party_size'])) {
            throw new ApiException('VALIDATION_ERROR', 'Numero di persone non valido', 422, ['fields' => ['party_size' => ['Max '.$cfg['max_party_size']]]]);
        }

        $data = $this->normalize($data);
        $starts = Carbon::parse($data['starts_at']);
        $slotMin = $cfg['slot_minutes'];
        $ends = ! empty($data['ends_at']) ? Carbon::parse($data['ends_at']) : $starts->copy()->addMinutes($slotMin);

        $earliest = now()->addHours($cfg['lead_hours']);
        if ($starts->lt($earliest)) {
            throw new ApiException('SLOT_UNAVAILABLE', 'Lo slot richiesto non e\' piu\' disponibile', 422);
        }
        $maxDay = now()->startOfDay()->addDays($cfg['max_days_ahead'])->endOfDay();
        if ($starts->gt($maxDay)) {
            throw new ApiException('SLOT_UNAVAILABLE', 'Lo slot supera l\'orizzonte di prenotazione', 422);
        }
        if (! in_array($starts->dayOfWeekIso, $cfg['weekdays'], true)) {
            throw new ApiException('SLOT_UNAVAILABLE', 'Giorno non disponibile', 422);
        }

        $hm = $starts->format('H:i');
        $inWindow = false;
        foreach ($cfg['windows'] as $w) {
            $slotEndHm = $ends->format('H:i');
            if ($hm >= $w['start'] && $slotEndHm <= $w['end'] && $starts->isSameDay($ends)) {
                // slot must align to grid
                [$sh, $sm] = array_map('intval', explode(':', $w['start']));
                $minsFromStart = ($starts->hour * 60 + $starts->minute) - ($sh * 60 + $sm);
                $duration = (int) round(($ends->getTimestamp() - $starts->getTimestamp()) / 60);
                if ($minsFromStart >= 0 && $minsFromStart % $slotMin === 0 && $duration === $slotMin) {
                    $inWindow = true;
                    break;
                }
            }
        }
        if (! $inWindow) {
            throw new ApiException('SLOT_UNAVAILABLE', 'Orario non valido per le finestre di disponibilita\'', 422);
        }

        return DB::transaction(function () use ($b, $data, $starts, $ends, $cfg, $slotMin) {
            $used = BusinessBooking::withoutGlobalScopes()
                ->where('business_id', $b->id)
                ->whereIn('status', ['pending', 'confirmed'])
                ->where('starts_at', '<', $ends)
                ->where(function ($q) use ($starts, $slotMin) {
                    $q->where('ends_at', '>', $starts)
                        ->orWhere(function ($q2) use ($starts, $slotMin) {
                            $q2->whereNull('ends_at')
                                ->whereRaw('DATE_ADD(starts_at, INTERVAL ? MINUTE) > ?', [$slotMin, $starts]);
                        });
                })
                ->lockForUpdate()
                ->count();

            if ($used >= $cfg['capacity_per_slot']) {
                throw new ApiException('SLOT_UNAVAILABLE', 'Lo slot e\' gia\' al completo', 422);
            }

            return BusinessBooking::withoutGlobalScopes()->create([
                'business_id' => $b->id,
                'customer_name' => $data['customer_name'],
                'customer_email' => $data['customer_email'] ?? null,
                'customer_phone' => $data['customer_phone'] ?? null,
                'service' => $data['service'] ?? null,
                'starts_at' => $starts,
                'ends_at' => $ends,
                'party_size' => isset($data['party_size']) ? (int) $data['party_size'] : null,
                'status' => 'pending',
                'notes' => $data['notes'] ?? null,
                'source' => 'portal',
                'created_by' => null,
            ]);
        });
    }

    /** Merge patch in settings.bookings e salva (touch business). */
    public function updateAvailability(Business $b, array $data): array
    {
        $allowed = [
            'enabled', 'mode', 'intro', 'confirm_message', 'slot_minutes', 'capacity_per_slot',
            'max_party_size', 'require_party_size', 'max_days_ahead', 'lead_hours', 'weekdays', 'windows',
        ];
        $patch = array_intersect_key($data, array_flip($allowed));

        if (isset($patch['mode']) && ! in_array($patch['mode'], ['request', 'calendar'], true)) {
            throw new ApiException('VALIDATION_ERROR', 'Modalita\' non valida', 422, ['fields' => ['mode' => ['Valori ammessi: request, calendar']]]);
        }
        if (isset($patch['slot_minutes']) && ! in_array((int) $patch['slot_minutes'], [30, 60], true)) {
            throw new ApiException('VALIDATION_ERROR', 'Durata slot non valida', 422, ['fields' => ['slot_minutes' => ['30 o 60']]]);
        }
        if (isset($patch['weekdays'])) {
            $wd = array_values(array_unique(array_map('intval', (array) $patch['weekdays'])));
            $wd = array_values(array_filter($wd, fn ($d) => $d >= 1 && $d <= 7));
            $patch['weekdays'] = $wd;
        }
        if (isset($patch['windows'])) {
            $windows = [];
            foreach ((array) $patch['windows'] as $w) {
                $start = $this->normalizeHm($w['start'] ?? null);
                $end = $this->normalizeHm($w['end'] ?? null);
                if (! $start || ! $end || $start >= $end) {
                    throw new ApiException('VALIDATION_ERROR', 'Finestra oraria non valida', 422, ['fields' => ['windows' => ['Ogni finestra richiede start < end (HH:MM)']]]);
                }
                $windows[] = ['start' => $start, 'end' => $end];
            }
            $patch['windows'] = $windows;
        }
        if (array_key_exists('require_party_size', $patch) && $patch['require_party_size'] !== null) {
            $patch['require_party_size'] = (bool) $patch['require_party_size'];
        }
        foreach (['enabled'] as $boolKey) {
            if (array_key_exists($boolKey, $patch)) {
                $patch[$boolKey] = (bool) $patch[$boolKey];
            }
        }
        foreach (['capacity_per_slot', 'max_party_size', 'max_days_ahead', 'lead_hours', 'slot_minutes'] as $intKey) {
            if (array_key_exists($intKey, $patch)) {
                $patch[$intKey] = (int) $patch[$intKey];
            }
        }

        $settings = $b->settings ?? [];
        $settings['bookings'] = array_merge((array) ($settings['bookings'] ?? []), $patch);
        $b->settings = $settings;
        $b->save();
        $b->touch();

        return $this->availabilityConfig($b->fresh());
    }

    /** true se party_size obbligatorio (flag o categoria food/ristorazione). */
    public function requiresPartySize(Business $b, ?array $cfg = null): bool
    {
        $cfg ??= $this->availabilityConfig($b);
        if (array_key_exists('require_party_size', $cfg) && $cfg['require_party_size'] !== null) {
            return (bool) $cfg['require_party_size'];
        }
        return $this->isFoodCategory($b);
    }

    public function isFoodCategory(Business $b): bool
    {
        if (! $b->relationLoaded('categories')) {
            $b->load('categories');
        }
        foreach ($b->categories as $c) {
            $slug = (string) ($c->slug ?? '');
            $name = (string) ($c->name ?? '');
            if (preg_match('/ristoraz|food|ristorant|bar|pizzer|trattor|oster|pub|birr|enotec/i', $slug.' '.$name)) {
                return true;
            }
        }
        return false;
    }

    public function publicConfig(array $cfg): array
    {
        return [
            'enabled' => (bool) $cfg['enabled'],
            'mode' => $cfg['mode'],
            'intro' => $cfg['intro'],
            'confirm_message' => $cfg['confirm_message'],
            'slot_minutes' => (int) $cfg['slot_minutes'],
            'max_party_size' => (int) $cfg['max_party_size'],
            // Esposto come booleano risolto dal chiamante (requiresPartySize).
            'require_party_size' => (bool) ($cfg['require_party_size'] ?? false),
            'max_days_ahead' => (int) $cfg['max_days_ahead'],
            'lead_hours' => (int) $cfg['lead_hours'],
        ];
    }

    private function normalizeHm(?string $v): ?string
    {
        if (! $v || ! preg_match('/^(\d{1,2}):(\d{2})$/', trim($v), $m)) {
            return null;
        }
        $h = (int) $m[1];
        $min = (int) $m[2];
        if ($h > 23 || $min > 59) {
            return null;
        }
        return sprintf('%02d:%02d', $h, $min);
    }

    private function find(Business $b, int $id): BusinessBooking
    {
        $bk = BusinessBooking::withoutGlobalScopes()->where('business_id', $b->id)->find($id);
        if (! $bk) {
            throw ApiException::notFound('Prenotazione');
        }
        return $bk;
    }

    private function normalize(array $d): array
    {
        foreach (['starts_at', 'ends_at'] as $k) {
            if (! empty($d[$k])) {
                $d[$k] = Carbon::parse($d[$k])->setTimezone(config('app.timezone'));
            }
        }
        if (! empty($d['starts_at']) && ! empty($d['ends_at']) && $d['ends_at'] < $d['starts_at']) {
            throw new ApiException('VALIDATION_ERROR', 'La fine deve essere dopo l\'inizio', 422, ['fields' => ['ends_at' => ['La fine deve essere dopo l\'inizio']]]);
        }
        return $d;
    }

    public static function rules(bool $partial = false): array
    {
        $req = $partial ? 'sometimes|' : 'required|';
        return [
            'customer_name' => $req.'string|max:120',
            'customer_email' => 'nullable|email|max:191',
            'customer_phone' => 'nullable|string|max:40',
            'service' => 'nullable|string|max:191',
            'starts_at' => $req.'date',
            'ends_at' => 'nullable|date',
            'party_size' => 'nullable|integer|min:1|max:100',
            'status' => 'sometimes|in:'.implode(',', BusinessBooking::STATUSES),
            'notes' => 'nullable|string|max:2000',
        ];
    }

    public static function availabilityRules(): array
    {
        return [
            'enabled' => 'sometimes|boolean',
            'mode' => 'sometimes|in:request,calendar',
            'intro' => 'sometimes|nullable|string|max:2000',
            'confirm_message' => 'sometimes|nullable|string|max:2000',
            'slot_minutes' => 'sometimes|integer|in:30,60',
            'capacity_per_slot' => 'sometimes|integer|min:1|max:500',
            'max_party_size' => 'sometimes|integer|min:1|max:200',
            'require_party_size' => 'sometimes|nullable|boolean',
            'max_days_ahead' => 'sometimes|integer|min:1|max:365',
            'lead_hours' => 'sometimes|integer|min:0|max:168',
            'weekdays' => 'sometimes|array|min:0|max:7',
            'weekdays.*' => 'integer|between:1,7',
            'windows' => 'sometimes|array|max:12',
            'windows.*.start' => 'required_with:windows|date_format:H:i',
            'windows.*.end' => 'required_with:windows|date_format:H:i',
        ];
    }
}
