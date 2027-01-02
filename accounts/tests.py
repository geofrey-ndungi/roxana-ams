import shutil
import tempfile
from datetime import timedelta
from io import BytesIO
from unittest.mock import patch
from uuid import uuid4

from django.contrib.admin.models import LogEntry
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Session, User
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


WINDOWS_EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
LINUX_FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"


class ResetPasswordTests(TestCase):
    def setUp(self):
        cache.clear()
        self.boss = User.objects.create_user("boss", password=OLD, role="ADMIN")
        self.teacher = User.objects.create_user("faith", password=OLD, role="TEACHER")
        self.student = User.objects.create_user("amani", password=OLD, role="STUDENT")

    def login(self, username, password):
        return APIClient().post(
            "/api/token/", {"username": username, "password": password}, format="json"
        )

    def reset(self, by, user):
        client = APIClient()
        if by:
            client.force_authenticate(by)
        return client.post(f"/api/users/{user.pk}/password/")

    def test_gives_a_password_that_works_and_ends_the_old_one(self):
        for user in [self.teacher, self.student]:
            device = APIClient()
            access = self.login(user.username, OLD).json()["access"]
            device.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
            self.assertEqual(device.get("/api/me/").status_code, 200)

            answer = self.reset(self.boss, user)
            self.assertEqual(answer.status_code, 200)
            self.assertEqual(answer.data["username"], user.username)
            self.assertEqual(device.get("/api/me/").status_code, 401)
            self.assertEqual(self.login(user.username, OLD).status_code, 401)
            self.assertEqual(
                self.login(user.username, answer.data["password"]).status_code, 200
            )
        entry = LogEntry.objects.get(object_id=str(self.teacher.pk))
        self.assertEqual((entry.user, str(entry)[:7]), (self.boss, "Changed"))
        self.assertNotIn(answer.data["password"], entry.change_message)

    def test_only_an_administrator_and_not_for_another_one(self):
        other = User.objects.create_user("other", password=OLD, role="ADMIN")
        staff = User.objects.create_user("staff", password=OLD, role="TEACHER", is_staff=True)
        gone = User.objects.create_user("gone", password=OLD, role="TEACHER", is_active=False)
        self.assertEqual(self.reset(None, self.student).status_code, 401)
        self.assertEqual(self.reset(self.teacher, self.student).status_code, 403)
        self.assertEqual(self.reset(self.student, self.student).status_code, 403)
        for user in [self.boss, other, staff, gone]:
            self.assertEqual(self.reset(self.boss, user).status_code, 404)
        for user in User.objects.all():
            self.assertTrue(user.check_password(OLD))

    def test_works_at_once_for_who_tried_too_often(self):
        while self.login("faith", "wrong").status_code != 429:
            pass
        password = self.reset(self.boss, self.teacher).data["password"]
        self.assertEqual(self.login("faith", password).status_code, 200)


class LanguageTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("amani", password=OLD)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def choose(self, language):
        return self.client.patch("/api/me/", {"language": language}, format="json")

    def test_the_choice_is_kept_in_the_account(self):
        self.assertEqual(self.client.get("/api/profile/me/").data["language"], "en")
        self.assertEqual(self.choose("sw").status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, "sw")
        self.assertEqual(self.client.get("/api/profile/me/").data["language"], "sw")

    def test_only_a_language_that_the_app_has(self):
        for language in ("fr", "", None, ["sw"]):
            self.assertEqual(self.choose(language).status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, "en")

    def test_nothing_else_can_be_changed(self):
        self.client.patch("/api/me/", {"language": "sw", "role": "ADMIN"}, format="json")
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, "STUDENT")

    def test_signed_out(self):
        answer = APIClient().patch("/api/me/", {"language": "sw"}, format="json")
        self.assertEqual(answer.status_code, 401)


class SessionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user("amani", password=OLD)
        self.other = User.objects.create_user("zawadi", password=OLD)

    def login(self, username="amani", browser=WINDOWS_EDGE):
        device = APIClient(HTTP_USER_AGENT=browser)
        response = device.post(
            "/api/token/", {"username": username, "password": OLD}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        device.refresh = response.json()["refresh"]
        device.credentials(HTTP_AUTHORIZATION=f"Bearer {response.json()['access']}")
        return device

    def works(self, device):
        """Both tokens have to agree about it."""
        access = device.get("/api/me/")
        refresh = self.refresh(device)
        self.assertEqual(access.status_code, refresh.status_code)
        return access.status_code == 200

    def refresh(self, device):
        return APIClient().post(
            "/api/token/refresh/", {"refresh": device.refresh}, format="json"
        )

    def logout(self, token):
        return APIClient().post("/api/logout/", {"refresh": token}, format="json")

    def sessions(self, device):
        response = device.get("/api/me/sessions/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_last_login_is_saved_only_after_the_right_password(self):
        student = User.objects.create_user(username="ana", password="Right-pass-1")
        login = {"username": "ana", "password": "wrong"}

        self.assertEqual(APIClient().post("/api/token/", login).status_code, 401)
        student.refresh_from_db()
        self.assertIsNone(student.last_login)

        login["password"] = "Right-pass-1"
        self.assertEqual(APIClient().post("/api/token/", login).status_code, 200)
        student.refresh_from_db()
        self.assertIsNotNone(student.last_login)

    def test_lists_your_own_devices_with_this_one_first(self):
        here = self.login()
        for browser in (ANDROID_CHROME, IPHONE_SAFARI, LINUX_FIREFOX, ""):
            self.login(browser=browser)
        self.login("zawadi")
        sessions = self.sessions(here)
        self.assertEqual([row["is_this"] for row in sessions], [True] + [False] * 4)
        self.assertEqual(
            {(row["device"], row["browser"]) for row in sessions},
            {
                ("Windows computer", "Edge"),
                ("Android phone", "Chrome"),
                ("iPhone", "Safari"),
                ("Linux computer", "Firefox"),
                ("Unknown device", "Unknown browser"),
            },
        )
        self.assertEqual(sessions[0]["device"], "Windows computer")

    def test_signs_out_one_device(self):
        here, phone, tablet = self.login(), self.login(browser=ANDROID_CHROME), self.login()
        row = next(r for r in self.sessions(here) if r["device"] == "Android phone")
        self.assertEqual(here.delete(f"/api/me/sessions/{row['id']}/").status_code, 204)

        self.assertFalse(self.works(phone))
        self.assertEqual(self.refresh(phone).json()["code"], "session_ended")
        self.assertTrue(self.works(here))
        self.assertTrue(self.works(tablet))
        self.assertEqual(here.delete(f"/api/me/sessions/{row['id']}/").status_code, 404)

    def test_signs_out_all_the_others(self):
        here, phone, stranger = self.login(), self.login(), self.login("zawadi")
        self.assertEqual(here.delete("/api/me/sessions/").status_code, 204)
        self.assertTrue(self.works(here))
        self.assertFalse(self.works(phone))
        self.assertTrue(self.works(stranger))

    def test_cannot_touch_someone_elses_device(self):
        here, stranger = self.login(), self.login("zawadi")
        row = self.sessions(stranger)[0]
        self.assertEqual(here.delete(f"/api/me/sessions/{row['id']}/").status_code, 404)
        self.assertEqual(here.delete(f"/api/me/sessions/{uuid4()}/").status_code, 404)
        self.assertTrue(self.works(stranger))

    def test_needs_a_login(self):
        nobody = APIClient()
        self.assertEqual(nobody.get("/api/me/sessions/").status_code, 401)
        self.assertEqual(nobody.delete("/api/me/sessions/").status_code, 401)
        self.assertEqual(nobody.delete(f"/api/me/sessions/{uuid4()}/").status_code, 401)

    def test_logging_out_ends_the_tokens(self):
        here, phone = self.login(), self.login()
        self.assertEqual(self.logout(here.refresh).status_code, 204)
        self.assertFalse(self.works(here))
        self.assertTrue(self.works(phone))
        # Again, or with nonsense, does nothing and says nothing
        for token in (here.refresh, "nonsense", None, 5, {}):
            with self.subTest(token=token):
                self.assertEqual(self.logout(token).status_code, 204)
        self.assertTrue(self.works(phone))

    def test_a_new_password_ends_every_session(self):
        self.login()
        self.login("zawadi")
        self.user.set_password(NEW)
        self.user.save()
        self.assertEqual(self.user.device_sessions.count(), 0)
        self.assertEqual(self.other.device_sessions.count(), 1)

    def test_other_changes_to_a_person_end_nothing(self):
        here = self.login()
        self.user.first_name = "Amani"
        self.user.save()
        self.assertTrue(self.works(here))

    def test_changing_it_yourself_leaves_only_this_device(self):
        here = self.login()
        self.login()
        response = here.post(
            "/api/me/password/", {"current": OLD, "new": NEW}, format="json"
        )
        here.credentials(HTTP_AUTHORIZATION=f"Bearer {response.json()['access']}")
        self.assertEqual([row["is_this"] for row in self.sessions(here)], [True])

    def test_last_seen_is_saved_now_and_then(self):
        here = self.login()
        row = Session.objects.get()
        here.get("/api/me/")
        self.assertEqual(Session.objects.get().last_seen, row.last_seen)
        Session.objects.update(last_seen=timezone.now() - timedelta(minutes=3))
        here.get("/api/me/")
        self.assertGreater(Session.objects.get().last_seen, row.last_seen)

    def test_old_rows_are_cleaned_up(self):
        here = self.login()
        self.login()
        old = Session.objects.exclude(pk=self.sessions(here)[0]["id"])
        old.update(last_seen=timezone.now() - timedelta(days=1, minutes=1))
        self.assertEqual(len(self.sessions(here)), 1)
        self.login("zawadi")
        self.assertEqual(self.user.device_sessions.count(), 1)

    def test_tokens_from_before_this_list_are_refused(self):
        device = APIClient()
        token = RefreshToken.for_user(self.user)
        device.refresh = str(token)
        device.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
        self.assertFalse(self.works(device))


class PhotoTests(TestCase):
    """A photo opens only for the person who got its address, while signed in."""

    def setUp(self):
        folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, folder)
        media = override_settings(MEDIA_ROOT=folder)
        media.enable()
        self.addCleanup(media.disable)

        self.boss = User.objects.create_user("boss", password=OLD, role="ADMIN")
        self.amani = User.objects.create_user("amani", password=OLD, role="STUDENT")
        self.zawadi = User.objects.create_user("zawadi", password=OLD, role="STUDENT")
        for user, color in ((self.amani, "red"), (self.zawadi, "blue")):
            self.give_photo(user, color)

    def give_photo(self, user, color):
        picture = BytesIO()
        Image.new("RGB", (8, 8), color).save(picture, "PNG")
        user.photo.save("me.png", ContentFile(picture.getvalue()))
        return picture.getvalue()

    def as_user(self, user):
        device = APIClient()
        device.force_authenticate(user)
        return device

    def address(self, viewer, owner):
        response = self.as_user(viewer).get(f"/api/students/{owner.pk}/profile/")
        return response.data["photo"]

    def test_opens_for_the_person_who_got_the_address(self):
        picture = self.give_photo(self.amani, "green")
        response = self.as_user(self.boss).get(self.address(self.boss, self.amani))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/png")
        self.assertEqual(response["Cache-Control"], "private, no-cache")
        self.assertEqual(b"".join(response.streaming_content), picture)

    def test_does_not_open_without_signing_in(self):
        self.assertEqual(APIClient().get(self.address(self.boss, self.amani)).status_code, 401)

    def test_signing_out_closes_it(self):
        device = APIClient()
        tokens = device.post(
            "/api/token/", {"username": "boss", "password": OLD}, format="json"
        ).json()
        device.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        address = self.address(self.boss, self.amani)
        opened = device.get(address)
        self.assertEqual(opened.status_code, 200)
        opened.close()
        device.post("/api/logout/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(device.get(address).status_code, 401)

    def test_an_address_does_not_work_for_anyone_else(self):
        address = self.address(self.boss, self.amani)
        self.assertEqual(self.as_user(self.zawadi).get(address).status_code, 404)

    def test_changing_the_number_does_not_show_another_photo(self):
        own = self.as_user(self.amani).get("/api/profile/me/").data["photo"]
        other = own.replace(f"/photos/{self.amani.pk}/", f"/photos/{self.zawadi.pk}/")
        self.assertNotEqual(own, other)
        device = self.as_user(self.amani)
        for address in (other, other.split("?")[0], other.split("?")[0] + "?code=\u00e9"):
            self.assertEqual(device.get(address).status_code, 404)

    def test_an_old_address_stops_when_the_photo_changes_or_goes(self):
        old = self.address(self.boss, self.amani)
        self.give_photo(self.amani, "green")
        new = self.address(self.boss, self.amani)
        self.assertEqual(self.as_user(self.boss).get(old).status_code, 404)
        self.amani.photo = ""
        self.amani.save()
        self.assertEqual(self.as_user(self.boss).get(new).status_code, 404)
        self.assertIsNone(self.address(self.boss, self.amani))

    def test_a_photo_the_browser_already_has_is_not_sent_again(self):
        device = self.as_user(self.boss)
        address = self.address(self.boss, self.amani)
        first = device.get(address)
        first.close()
        again = device.get(address, HTTP_IF_NONE_MATCH=first["ETag"])
        self.assertEqual(again.status_code, 304)

    def test_a_missing_file_is_not_found(self):
        address = self.address(self.boss, self.amani)
        self.amani.photo.storage.delete(self.amani.photo.name)
        self.assertEqual(self.as_user(self.boss).get(address).status_code, 404)

    def test_the_file_itself_is_only_for_the_django_admin(self):
        path = self.amani.photo.url
        browser = Client()
        self.assertEqual(browser.get(path).status_code, 404)
        browser.force_login(self.zawadi)
        self.assertEqual(browser.get(path).status_code, 404)

        # Staff without the right to see users: only their own photo
        staff = User.objects.create_user("staff", password=OLD, is_staff=True)
        self.give_photo(staff, "black")
        browser.force_login(staff)
        self.assertEqual(browser.get(path).status_code, 404)
        self.assertEqual(browser.get(staff.photo.url).status_code, 200)

        browser.force_login(User.objects.create_superuser("root", password=OLD))
        self.assertEqual(browser.get(path).status_code, 200)
        self.assertEqual(browser.get("/media/../manage.py").status_code // 100, 4)
        self.assertEqual(browser.get("/media/photos/").status_code, 404)
