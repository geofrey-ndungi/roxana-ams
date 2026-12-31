from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
from .passwords import MAX_TRIES
from .tries import SAME_PERSON

OLD = "hk7m-pq4x-w9ra"
NEW = "blue river 42 stones"


class ChangePasswordTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            "amani.kamau", password=OLD, first_name="Amani", last_name="Kamau"
        )
        self.other = User.objects.create_user("zawadi", password=OLD)

    def login(self, username="amani.kamau", password=OLD):
        """A new device. Returns it with its tokens, or None when refused."""
        device = APIClient()
        response = device.post(
            "/api/token/", {"username": username, "password": password}, format="json"
        )
        if response.status_code != 200:
            return None
        device.tokens = response.json()
        self.use(device, device.tokens["access"])
        return device

    def use(self, device, access):
        device.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def change(self, device, current=OLD, new=NEW, **extra):
        return device.post(
            "/api/me/password/", {"current": current, "new": new, **extra}, format="json"
        )

    def refresh(self, token):
        return APIClient().post("/api/token/refresh/", {"refresh": token}, format="json")

    def test_changes_the_password(self):
        response = self.change(self.login())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {"access", "refresh"})
        self.assertIsNone(self.login(password=OLD))
        self.assertIsNotNone(self.login(password=NEW))

    def test_needs_a_login(self):
        self.assertEqual(self.change(APIClient()).status_code, 401)

    def test_signs_out_other_devices_but_not_this_one(self):
        here, there, stranger = self.login(), self.login(), self.login("zawadi")
        fresh = self.change(here).json()

        self.assertEqual(there.get("/api/me/").status_code, 401)
        refused = self.refresh(there.tokens["refresh"])
        self.assertEqual(refused.status_code, 401)
        self.assertEqual(refused.json()["code"], "password_changed")

        self.use(here, fresh["access"])
        self.assertEqual(here.get("/api/me/").status_code, 200)
        renewed = self.refresh(fresh["refresh"])
        self.assertEqual(renewed.status_code, 200)
        self.use(here, renewed.json()["access"])
        self.assertEqual(here.get("/api/me/").status_code, 200)

        self.assertEqual(stranger.get("/api/me/").status_code, 200)
        self.assertEqual(self.refresh(stranger.tokens["refresh"]).status_code, 200)

    def test_wrong_current_password_changes_nothing(self):
        device = self.login()
        response = self.change(device, current="wrong")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()), ["current"])
        self.assertEqual(device.get("/api/me/").status_code, 200)
        self.assertIsNotNone(self.login())

    def test_refuses_weak_passwords(self):
        device = self.login()
        for new in [
            "short7!", "password123", "8264019375", "amani.kamau1", "amanikamau",
            OLD, f"{NEW} ", f" {NEW}", "        ", "", "x1" * 65,
        ]:
            with self.subTest(new=new):
                response = self.change(device, new=new)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(list(response.json()), ["new"])
        self.assertIsNotNone(self.login())

    def test_stops_guessing(self):
        device = self.login()
        for _ in range(MAX_TRIES):
            self.assertEqual(self.change(device, current="wrong").status_code, 400)
        # Even the right one has to wait now
        self.assertEqual(self.change(device).status_code, 429)
        self.assertIsNotNone(self.login())
        # Someone else isn't held up by it
        self.assertEqual(self.change(self.login("zawadi")).status_code, 200)

    def test_right_password_starts_the_count_again(self):
        device = self.login()
        for _ in range(MAX_TRIES - 1):
            self.change(device, current="wrong")
        self.assertEqual(self.change(device, new="short").status_code, 400)
        self.assertEqual(self.change(device, current="wrong").status_code, 400)
        self.assertEqual(self.change(device).status_code, 200)

    def test_only_your_own_password(self):
        self.change(self.login(), id=self.other.pk, username="zawadi", user=self.other.pk)
        self.other.refresh_from_db()
        self.assertTrue(self.other.check_password(OLD))

    def test_reset_in_the_admin_site_signs_out_too(self):
        device = self.login()
        self.user.set_password(NEW)
        self.user.save()
        self.assertEqual(device.get("/api/me/").status_code, 401)
        self.assertEqual(self.refresh(device.tokens["refresh"]).status_code, 401)

    def test_refresh_refuses_deleted_people_and_older_tokens(self):
        token = RefreshToken.for_user(self.user)
        del token["hash_password"]
        response = self.refresh(str(token))
        self.assertEqual(response.status_code, 401)
        self.assertNotEqual(response.json()["code"], "password_changed")

        device = self.login()
        self.user.delete()
        self.assertEqual(self.refresh(device.tokens["refresh"]).status_code, 401)


class LoginLimitTests(TestCase):
    def setUp(self):
        cache.clear()
        for name in ("amani", "zawadi"):
            User.objects.create_user(name, password=OLD, is_staff=True)

    def login(self, username="amani", password="wrong", address="10.0.0.1"):
        return APIClient(REMOTE_ADDR=address).post(
            "/api/token/", {"username": username, "password": password}, format="json"
        )

    def test_waits_after_too_many_wrong_tries(self):
        for _ in range(SAME_PERSON):
            self.assertEqual(self.login().status_code, 401)
        # Even the right password has to wait, or guessing would still pay off
        response = self.login(password=OLD)
        self.assertEqual(response.status_code, 429)
        self.assertIn("15 minutes", response.json()["detail"])
        # A classmate at the same address, and the owner at home, still get in
        self.assertEqual(self.login("zawadi", OLD).status_code, 200)
        self.assertEqual(self.login(password=OLD, address="10.0.0.2").status_code, 200)

    def test_a_good_login_starts_the_count_again(self):
        for _ in range(2):
            for _ in range(SAME_PERSON - 1):
                self.login()
            self.assertEqual(self.login(password=OLD).status_code, 200)

    def test_unknown_usernames_look_the_same(self):
        for _ in range(SAME_PERSON):
            self.assertEqual(self.login("nobody").json(), self.login().json())
        self.assertEqual(self.login("nobody").status_code, 429)
        self.assertEqual(self.login().status_code, 429)

    @patch("accounts.tries.SAME_ADDRESS", 4)
    def test_one_address_cannot_try_many_accounts(self):
        # Good logins don't use up the limit
        for _ in range(6):
            self.assertEqual(self.login("zawadi", OLD).status_code, 200)
        for number in range(4):
            self.assertEqual(self.login(f"person{number}").status_code, 401)
        self.assertEqual(self.login("person9").status_code, 429)
        self.assertEqual(self.login("person9", address="10.0.0.2").status_code, 401)

    @patch("accounts.tries.SAME_ACCOUNT", 4)
    def test_many_addresses_cannot_try_one_account(self):
        for number in range(4):
            self.assertEqual(self.login(address=f"10.0.1.{number}").status_code, 401)
        self.assertEqual(self.login(address="10.0.1.9").status_code, 429)

    @patch("accounts.tries.SAME_ACCOUNT", SAME_PERSON + 2)
    def test_waiting_does_not_lock_out_everyone_else(self):
        for _ in range(SAME_PERSON * 3):
            self.login()
        self.assertEqual(self.login(password=OLD, address="10.0.0.2").status_code, 200)

    def test_the_admin_site_has_the_same_limit(self):
        def admin_login(password):
            return self.client.post(
                "/admin/login/", {"username": "amani", "password": password}
            ).status_code

        self.assertEqual(admin_login(OLD), 302)
        self.client.logout()
        for _ in range(SAME_PERSON):
            self.assertEqual(admin_login("wrong"), 200)
        self.assertEqual(admin_login(OLD), 200)  # the login page again
