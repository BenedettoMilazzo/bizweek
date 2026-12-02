<?php

namespace App\Services\Directory;

use App\Models\BusinessReview;
use App\Models\Report;
use App\Services\Business\BusinessService;
use App\Services\Settings\SettingsService;
use App\Services\Settings\StaffNotifier;

/** Segnalazioni dal portale: avviso allo staff e occultamento automatico delle recensioni oltre la soglia. */
class ReportService
{
    public function __construct(private SettingsService $settings, private StaffNotifier $notifier, private BusinessService $businesses) {}

    public function create(array $data, ?int $userId): Report
    {
        $r = Report::create([
            'reportable_type' => $data['type'], 'reportable_id' => $data['id'], 'reason' => $data['reason'], 'message' => $data['message'] ?? null,
            'reporter_user_id' => $userId, 'reporter_email' => $data['email'] ?? null,
        ]);
        $threshold = $this->settings->int('reports.auto_hide_threshold');
        if ($threshold > 0 && $data['type'] === 'business_review') {
            $open = Report::where('reportable_type', 'business_review')->where('reportable_id', $data['id'])->whereIn('status', ['open', 'in_review'])->count();
            $review = BusinessReview::withoutGlobalScopes()->find($data['id']);
            if ($review && $open >= $threshold && $review->status === 'approved') {
                $review->update(['status' => 'hidden', 'moderation_note' => "Nascosta automaticamente dopo $open segnalazioni"]);
                $this->businesses->recalcRating($review->business_id);
            }
        }
        $this->notifier->notify('report_created', 'Nuova segnalazione', 'Motivo: '.$data['reason'].' ('.$data['type'].' #'.$data['id'].')', '/admin/moderazione');
        return $r;
    }
}
