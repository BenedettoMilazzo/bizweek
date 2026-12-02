<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Services\Auth\AuthService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Password as PasswordRule;

class AccountController extends Controller
{
    public function __construct(private AuthService $auth) {}

    public function show(Request $request)
    {
        return ApiResponse::ok($this->auth->profile($request->user()));
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'first_name' => 'sometimes|required|string|max:100',
            'last_name' => 'sometimes|required|string|max:100',
            'phone' => 'nullable|string|max:30',
            'locale' => 'sometimes|in:it,en',
        ]);
        $request->user()->fill($data)->save();
        return ApiResponse::ok($this->auth->profile($request->user()));
    }

    public function password(Request $request)
    {
        $data = $request->validate([
            'current_password' => 'required|string',
            'password' => ['required', 'confirmed', \App\Support\Security\PasswordPolicy::rule()],
        ]);
        $this->auth->changePassword($request->user(), $data['current_password'], $data['password']);
        return ApiResponse::ok(['message' => 'Password aggiornata']);
    }

    public function destroy(Request $request)
    {
        $request->validate(['password' => 'required|string']);
        $this->auth->deleteAccount($request->user(), $request->input('password'));
        return ApiResponse::ok(null);
    }

    public function notifications(Request $request)
    {
        return ApiResponse::paginated($request->user()->notifications()->paginate(20));
    }

    public function readNotification(Request $request, string $notificationId)
    {
        $request->user()->notifications()->whereKey($notificationId)->firstOrFail()->markAsRead();
        return ApiResponse::ok(null);
    }

    public function readAllNotifications(Request $request)
    {
        $request->user()->unreadNotifications->markAsRead();
        return ApiResponse::ok(null);
    }

    public function twoFactorStatus(Request $request, \App\Services\Auth\TwoFactorService $tf)
    {
        return ApiResponse::ok($tf->status($request->user()));
    }

    public function twoFactorSetup(Request $request, \App\Services\Auth\TwoFactorService $tf)
    {
        return ApiResponse::ok($tf->setup($request->user()));
    }

    public function twoFactorConfirm(Request $request, \App\Services\Auth\TwoFactorService $tf)
    {
        $data = $request->validate(['code' => 'required|string|max:10']);
        return ApiResponse::ok($tf->confirm($request->user(), $data['code']));
    }

    public function twoFactorDisable(Request $request, \App\Services\Auth\TwoFactorService $tf)
    {
        $data = $request->validate(['password' => 'required|string']);
        $tf->disable($request->user(), $data['password']);
        return ApiResponse::ok($tf->status($request->user()->fresh()));
    }
}
