<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Services\Engagement\BookingService;
use App\Services\Engagement\MessageService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** Scheda attivita' nel backoffice: prenotazioni e risposte della piattaforma ai messaggi. */
class AdminEngagementController extends Controller
{
    public function __construct(private BookingService $bookings, private MessageService $messages) {}

    public function messageThread(int $id, int $messageId)
    {
        return ApiResponse::ok($this->messages->businessThread(Business::withTrashed()->findOrFail($id), $messageId));
    }

    public function replyMessage(Request $r, int $id, int $messageId)
    {
        $data = $r->validate(['body' => 'required|string|min:2|max:4000']);
        return ApiResponse::created($this->messages->reply(Business::withTrashed()->findOrFail($id), $messageId, $r->user(), $data['body'], 'platform'));
    }

    public function bookings(Request $r, int $id)
    {
        $p = $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date', 'status' => 'nullable|in:pending,confirmed,cancelled,completed,no_show']);
        return ApiResponse::ok($this->bookings->list(Business::withTrashed()->findOrFail($id), $p));
    }

    public function storeBooking(Request $r, int $id)
    {
        return ApiResponse::created($this->bookings->create(Business::withTrashed()->findOrFail($id), $r->validate(BookingService::rules()), $r->user(), 'admin'));
    }

    public function updateBooking(Request $r, int $id, int $bookingId)
    {
        return ApiResponse::ok($this->bookings->update(Business::withTrashed()->findOrFail($id), $bookingId, $r->validate(BookingService::rules(true))));
    }

    public function destroyBooking(int $id, int $bookingId)
    {
        $this->bookings->delete(Business::withTrashed()->findOrFail($id), $bookingId);
        return ApiResponse::ok(['deleted' => true]);
    }
}
