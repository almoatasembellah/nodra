<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    /** Requests from the SPA origin get the session cookie (Sanctum stateful). */
    private function spa(): static
    {
        return $this->withHeaders(['Origin' => 'http://localhost:5173', 'Accept' => 'application/json']);
    }

    public function test_customer_can_register_and_is_signed_in(): void
    {
        $res = $this->spa()->postJson('/api/v1/auth/register', [
            'name' => 'Al-Mutasim Bellah',
            'email' => 'Bellah.Customer@nodra.test',
            'phone' => '01012345678',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ]);

        $res->assertCreated()
            ->assertJsonPath('data.email', 'bellah.customer@nodra.test')
            ->assertJsonPath('data.is_staff', false)
            ->assertJsonPath('data.permissions', []);

        $this->spa()->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.name', 'Al-Mutasim Bellah');
    }

    public function test_register_rejects_non_egyptian_phone_with_arabic_message(): void
    {
        $this->spa()->withHeader('X-Locale', 'ar')->postJson('/api/v1/auth/register', [
            'name' => 'Al-Mutasim Bellah',
            'email' => 'bellah2@nodra.test',
            'phone' => '0201234',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])->assertStatus(422)
            ->assertJsonPath('code', 'VALIDATION')
            ->assertJsonPath('errors.phone.0', 'اكتبي رقم موبايل مصري صحيح (11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015).');
    }

    public function test_super_admin_can_log_in_and_has_every_permission(): void
    {
        $res = $this->spa()->postJson('/api/v1/auth/login', [
            'email' => 'almutasim.bellah@nodra.test',
            'password' => 'Bellah-test-1234',
        ]);

        $res->assertOk()
            ->assertJsonPath('data.is_super_admin', true)
            ->assertJsonPath('data.is_staff', true);
        $this->assertContains('users.manage', $res->json('data.permissions'));
    }

    public function test_wrong_password_gives_one_generic_message(): void
    {
        $this->spa()->withHeader('X-Locale', 'en')->postJson('/api/v1/auth/login', [
            'email' => 'almutasim.bellah@nodra.test',
            'password' => 'nope-nope-1',
        ])->assertStatus(422)->assertJsonPath('errors.email.0', 'The email or password is incorrect.');
    }

    public function test_deactivated_user_cannot_log_in_and_is_kicked_out(): void
    {
        $user = User::factory()->create(['email' => 'bellah.off@nodra.test', 'password' => 'secret123', 'is_active' => false]);

        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'bellah.off@nodra.test', 'password' => 'secret123'])
            ->assertStatus(422);

        $this->actingAs($user)->getJson('/api/v1/auth/me')->assertForbidden()->assertJsonPath('code', 'ACCOUNT_INACTIVE');
    }

    public function test_login_is_rate_limited_per_email(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->spa()->postJson('/api/v1/auth/login', ['email' => 'almutasim.bellah@nodra.test', 'password' => 'wrong-'.$i]);
        }

        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'almutasim.bellah@nodra.test', 'password' => 'Bellah-test-1234'])
            ->assertStatus(429)->assertJsonPath('code', 'TOO_MANY');
    }

    public function test_requests_without_a_session_work(): void
    {
        // No Origin header → not stateful → no session; must not crash the rate limiter
        $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('ok', true);
        $this->withHeader('X-Locale', 'en')->getJson('/api/v1/health')->assertJsonPath('locale', 'en');
        $this->postJson('/api/v1/client-log', ['message' => 'Al-Mutasim Bellah test error', 'url' => 'http://localhost/x'])->assertNoContent();
    }

    public function test_guest_gets_401_json_on_me(): void
    {
        $this->getJson('/api/v1/auth/me')->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
    }

    public function test_logout_ends_the_session(): void
    {
        $this->spa()->postJson('/api/v1/auth/login', ['email' => 'almutasim.bellah@nodra.test', 'password' => 'Bellah-test-1234'])->assertOk();
        $this->spa()->postJson('/api/v1/auth/logout')->assertOk();

        $this->app['auth']->forgetGuards();
        $this->spa()->getJson('/api/v1/auth/me')->assertUnauthorized();
    }
}
