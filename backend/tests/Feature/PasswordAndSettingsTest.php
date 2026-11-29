<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class PasswordAndSettingsTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    public function test_forgot_password_same_answer_and_link_to_the_spa(): void
    {
        Notification::fake();
        $this->withoutDefer(); // the email is sent "after the response"
        config(['nodra.frontend_url' => 'http://localhost:5173']);
        $user = User::factory()->create(['email' => 'bellah.reset@nodra.test', 'name' => 'Al-Mutasim Bellah']);

        $a = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'Bellah.Reset@nodra.test'])->assertOk()->json('message');
        $b = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@nodra.test'])->assertOk()->json('message');
        $this->assertSame($a, $b); // no account fishing

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function ($n) use (&$token, $user) {
            $token = $n->token;
            $mail = $n->toMail($user);

            return str_starts_with($mail->actionUrl, 'http://localhost:5173/reset-password?token=');
        });

        $this->postJson('/api/v1/auth/reset-password', ['token' => 'wrong', 'email' => $user->email, 'password' => 'newpass99', 'password_confirmation' => 'newpass99'])
            ->assertStatus(422);
        $this->postJson('/api/v1/auth/reset-password', ['token' => $token, 'email' => $user->email, 'password' => 'newpass99', 'password_confirmation' => 'newpass99'])
            ->assertOk();
        $this->assertTrue(Hash::check('newpass99', $user->fresh()->password));
        // a token works once
        $this->postJson('/api/v1/auth/reset-password', ['token' => $token, 'email' => $user->email, 'password' => 'again999', 'password_confirmation' => 'again999'])
            ->assertStatus(422);
    }

    public function test_settings_permissions_and_validation(): void
    {
        $admin = User::where('email', 'almutasim.bellah@nodra.test')->first();
        $res = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/settings')->assertOk();
        $res->assertJsonPath('data.cod_enabled', true)->assertJsonPath('data.gateway.driver', 'fake');

        $ok = ['notify_emails' => 'a@nodra.test, b@nodra.test', 'contact_phone' => '٠١٠١٢٣٤٥٦٧٨', 'contact_whatsapp' => '+201112345678', 'cod_enabled' => true, 'online_enabled' => true];
        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/admin/settings', $ok)->assertOk()
            ->assertJsonPath('data.contact_phone', '01012345678')->assertJsonPath('data.contact_whatsapp', '01112345678')
            ->assertJsonPath('data.mail.team_recipients', ['a@nodra.test', 'b@nodra.test']);
        $this->getJson('/api/v1/store-info')->assertJsonPath('data.contact_whatsapp', '01112345678');

        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/admin/settings', ['notify_emails' => 'bad-email'] + $ok)->assertStatus(422)->assertJsonValidationErrors('notify_emails');
        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/admin/settings', ['cod_enabled' => false, 'online_enabled' => false] + $ok)->assertStatus(422);
        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/admin/settings', ['contact_phone' => '123'] + $ok)->assertStatus(422);

        $staff = User::factory()->create();
        $staff->syncPermissions(['dashboard.view', 'orders.view']);
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/settings')->assertForbidden();
    }
}
