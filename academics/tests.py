import json
import re
import shutil
import tempfile
from datetime import date, time, timedelta
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import SimpleTestCase, TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import Guardian, User
from .examination_views import grade_for_percentage
from .school_year import current_academic_year, current_term
from .urls import urlpatterns
from .models import (
    Announcement,
    AcademicYear,
    Attendance,
    Enrollment,
    Examination,
    ExaminationAbsence,
    ExaminationMark,
    ExaminationSubject,
    Lesson,
    Period,
    SchoolClass,
    Subject,
    SubjectClass,
    Term,
)


class RoxanaGradeScaleTests(SimpleTestCase):
    def test_grade_4_to_6_boundaries(self):
        self.assertEqual(grade_for_percentage("Grade 4", 80), ("EE", 4))
        self.assertEqual(grade_for_percentage("Grade 6", 65), ("ME", 3))
        self.assertEqual(grade_for_percentage("Grade 5", 50), ("AE", 2))
        self.assertEqual(grade_for_percentage("Grade 4", 49.99), ("BE", 1))

    def test_grade_7_to_9_boundaries(self):
        self.assertEqual(grade_for_percentage("Grade 7", 90), ("EE1", 8))
        self.assertEqual(grade_for_percentage("Grade 8", 75), ("EE2", 7))
        self.assertEqual(grade_for_percentage("Grade 9", 58), ("ME1", 6))
        self.assertEqual(grade_for_percentage("Grade 7", 41), ("ME2", 5))
        self.assertEqual(grade_for_percentage("Grade 8", 31), ("AE1", 4))
        self.assertEqual(grade_for_percentage("Grade 9", 21), ("AE2", 3))
        self.assertEqual(grade_for_percentage("Grade 7", 11), ("BE1", 2))
        self.assertEqual(grade_for_percentage("Grade 9", 10), ("BE2", 1))


class WorkspaceSearchTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="workspace-admin", password="test-password", role="ADMIN"
        )
        self.teacher = User.objects.create_user(
            username="jordan-teacher",
            password="test-password",
            role="TEACHER",
            first_name="Jordan",
            last_name="Teacher",
        )
        self.other_teacher = User.objects.create_user(
            username="other-teacher",
            password="test-password",
            role="TEACHER",
        )
        self.student = User.objects.create_user(
            username="jordan-student",
            password="test-password",
            role="STUDENT",
            first_name="Jordan",
            last_name="Student",
        )
        self.other_student = User.objects.create_user(
            username="other-student",
            password="test-password",
            role="STUDENT",
            first_name="Taylor",
            last_name="Student",
        )
        self.year = AcademicYear.objects.create(
            year=2026,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            is_active=True,
        )
        self.school_class = SchoolClass.objects.create(
            name="Jordan Class", class_teacher=self.teacher
        )
        other_class = SchoolClass.objects.create(
            name="Other Class", class_teacher=self.other_teacher
        )
        Enrollment.objects.create(
            student=self.student,
            school_class=self.school_class,
            academic_year=self.year,
        )
        Enrollment.objects.create(
            student=self.other_student,
            school_class=other_class,
            academic_year=self.year,
        )
        self.client = APIClient()

    def test_admin_can_search_students_teachers_and_classes(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/workspace-search/?q=Jordan")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [student["id"] for student in response.data["students"]],
            [self.student.id],
        )
        self.assertEqual(
            [teacher["id"] for teacher in response.data["teachers"]],
            [self.teacher.id],
        )
        self.assertEqual(
            [school_class["id"] for school_class in response.data["classes"]],
            [self.school_class.id],
        )

    def test_teacher_search_is_limited_to_students_in_their_classes(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.get("/api/workspace-search/?q=Student")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [student["id"] for student in response.data["students"]],
            [self.student.id],
        )
        self.assertEqual(response.data["teachers"], [])
        self.assertEqual(response.data["classes"], [])

    def test_teacher_finds_students_of_a_class_from_the_subjects_page(self):
        subject = Subject.objects.create(name="Music", code="MUS")
        SubjectClass.objects.create(
            subject=subject, school_class=self.school_class, teacher=self.other_teacher
        )
        self.client.force_authenticate(self.other_teacher)

        students = self.client.get("/api/workspace-search/?q=Jordan").data["students"]

        self.assertEqual([student["id"] for student in students], [self.student.id])
        self.assertEqual(students[0]["class_name"], "Jordan Class")
        self.assertFalse(students[0]["in_own_class"])

    def test_teacher_gets_only_released_results_to_open(self):
        term = Term.objects.create(
            name="Term 1",
            academic_year=self.year,
            start_date=date(2026, 1, 5),
            end_date=date(2026, 4, 5),
        )
        exam = Examination.objects.create(
            title="Opener",
            term=term,
            school_class=self.school_class,
            created_by=self.admin,
        )
        paper = ExaminationSubject.objects.create(
            examination=exam,
            subject=Subject.objects.create(name="Music", code="MUS"),
            teacher=self.teacher,
        )
        enrollment = Enrollment.objects.get(student=self.student)
        ExaminationMark.objects.create(
            examination_subject=paper, enrollment=enrollment, score=70
        )
        self.client.force_authenticate(self.teacher)
        url = "/api/workspace-search/?q=Jordan"

        student = self.client.get(url).data["students"][0]
        self.assertIsNone(student["examination"])
        self.assertTrue(student["in_own_class"])

        exam.released_at = timezone.now()
        exam.save()
        student = self.client.get(url).data["students"][0]
        self.assertEqual(student["examination"], exam.id)
        self.assertEqual(student["enrollment"], enrollment.id)

    def test_names_that_start_with_the_letters_come_first(self):
        User.objects.create_user(
            username="abel-major", password="x", role="TEACHER", first_name="Abel", last_name="Major"
        )
        self.client.force_authenticate(self.admin)

        # One letter is enough, and "Abel Major" only has the j inside
        teachers = self.client.get("/api/workspace-search/?q=j").data["teachers"]

        self.assertEqual(
            [teacher["name"] for teacher in teachers], ["Jordan Teacher", "Abel Major"]
        )

    def test_student_cannot_use_workspace_search(self):
        self.client.force_authenticate(self.student)

        response = self.client.get("/api/workspace-search/?q=Jordan")

        self.assertEqual(response.status_code, 403)


class StudentDirectoryTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="directory-admin", password="test-password", role="ADMIN"
        )
        self.student = User.objects.create_user(
            username="directory-student",
            password="test-password",
            role="STUDENT",
            first_name="Alex",
            last_name="Student",
            admission_number="ADM-100",
            gender=User.Gender.FEMALE,
            phone_number="0700000000",
        )
        self.teacher = User.objects.create_user(
            username="directory-teacher", password="test-password", role="TEACHER"
        )
        self.year = AcademicYear.objects.create(
            year=2026,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            is_active=True,
        )
        self.school_class = SchoolClass.objects.create(
            name="Grade 5 East", class_teacher=self.teacher
        )
        self.enrollment = Enrollment.objects.create(
            student=self.student,
            school_class=self.school_class,
            academic_year=self.year,
        )
        self.client = APIClient()

    def test_admin_can_view_student_details_and_current_class(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get("/api/students/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total"], 1)
        self.assertEqual(response.data["academic_year"], 2026)
        self.assertEqual(response.data["students"][0]["name"], "Alex Student")
        self.assertEqual(
            response.data["students"][0]["admission_number"], "ADM-100"
        )
        self.assertEqual(response.data["students"][0]["gender"], "Female")
        self.assertEqual(response.data["students"][0]["class_name"], "Grade 5 East")

    def test_non_admin_cannot_view_student_directory(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.get("/api/students/")

        self.assertEqual(response.status_code, 403)

    def test_admin_can_view_a_student_profile(self):
        Attendance.objects.create(
            enrollment=self.enrollment,
            date=date(2026, 2, 1),
            status=Attendance.Status.PRESENT,
        )
        Guardian.objects.create(
            student=self.student,
            name="Alex Guardian",
            relationship="Parent",
            phone_number="0711111111",
        )
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            f"/api/students/{self.student.id}/profile/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], self.student.id)
        self.assertEqual(response.data["full_name"], "Alex Student")
        self.assertEqual(response.data["school_class"], "Grade 5 East")
        self.assertEqual(response.data["attendance"]["PRESENT"], 1)
        self.assertEqual(response.data["attendance"]["ABSENT"], 0)
        self.assertEqual(response.data["guardians"][0]["name"], "Alex Guardian")

    def test_student_can_still_view_their_own_profile(self):
        self.client.force_authenticate(self.student)

        response = self.client.get("/api/profile/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], self.student.id)
        self.assertEqual(response.data["full_name"], "Alex Student")

    def test_only_an_administrator_changes_their_own_profile(self):
        url = "/api/profile/me/"
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            url,
            {
                "first_name": "Grace", "last_name": "Office", "email": "office@example.com",
                "phone_number": "0712 345 678",
                "role": "STUDENT", "username": "other", "is_superuser": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["full_name"], "Grace Office")
        self.assertEqual(response.data["email"], "office@example.com")
        username = self.admin.username
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.first_name, "Grace")
        # Nothing but their details
        self.assertEqual((self.admin.role, self.admin.username), ("ADMIN", username))
        self.assertFalse(self.admin.is_superuser)
        response = self.client.patch(url, {"email": "office"}, format="json")
        self.assertEqual(response.status_code, 400)

        for user in (self.teacher, self.student):
            with self.subTest(role=user.role):
                self.client.force_authenticate(user)
                response = self.client.patch(url, {"first_name": "New"}, format="json")
                self.assertEqual(response.status_code, 403)
                user.refresh_from_db()
                self.assertNotEqual(user.first_name, "New")

    def test_everyone_gets_the_school_year_that_has_started(self):
        AcademicYear.objects.all().update(
            start_date=date(2026, 1, 5), end_date=date(2026, 10, 30)
        )
        AcademicYear.objects.create(
            year=2027, start_date=date(2027, 1, 4), end_date=date(2027, 10, 29)
        )
        for user in (self.admin, self.teacher, self.student):
            self.client.force_authenticate(user)
            for today, year in ((date(2027, 1, 3), 2026), (date(2027, 1, 4), 2027)):
                with self.subTest(role=user.role, today=today):
                    with patch("django.utils.timezone.localdate", return_value=today):
                        response = self.client.get("/api/profile/me/")
                    self.assertEqual(response.data["school_year"], year)

    def test_non_admin_cannot_view_a_student_profile(self):
        for user in (self.teacher, self.student):
            with self.subTest(role=user.role):
                self.client.force_authenticate(user)

                response = self.client.get(
                    f"/api/students/{self.student.id}/profile/"
                )

                self.assertEqual(response.status_code, 403)

    def test_admin_profile_endpoint_does_not_expose_non_students(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            f"/api/students/{self.teacher.id}/profile/"
        )

        self.assertEqual(response.status_code, 404)

    def test_admin_profile_lists_released_exams_newest_first(self):
        term = Term.objects.create(
            academic_year=self.year,
            name=Term.TermName.TERM_1,
            start_date=date(2026, 1, 5),
            end_date=date(2026, 4, 3),
        )
        subjects = [
            Subject.objects.create(name=name, code=name[:3].upper())
            for name in ("Mathematics", "Science")
        ]
        for title, scores, released in (
            ("Opener", (60, 71), True),
            ("Final", (80, 81), True),
            ("Secret", (10, 10), False),
        ):
            exam = Examination.objects.create(
                title=title,
                term=term,
                school_class=self.school_class,
                created_by=self.admin,
                released_at=timezone.now() if released else None,
            )
            for subject, score in zip(subjects, scores):
                paper = ExaminationSubject.objects.create(
                    examination=exam, subject=subject, teacher=self.teacher
                )
                ExaminationMark.objects.create(
                    examination_subject=paper, enrollment=self.enrollment, score=score
                )
        self.client.force_authenticate(self.admin)

        data = self.client.get(f"/api/students/{self.student.id}/profile/").data

        self.assertEqual(
            [(exam["title"], exam["mean"], exam["level"]) for exam in data["exams"]],
            [("Final", 80.5, "EE"), ("Opener", 65.5, "ME")],
        )
        self.assertEqual(data["exams"][0]["enrollment"], self.enrollment.id)
        self.assertEqual(data["school_class_id"], self.school_class.id)

    def test_admin_can_edit_a_student_and_their_guardians(self):
        Guardian.objects.create(
            student=self.student, name="Old", relationship="Parent", phone_number="0711111111"
        )
        self.client.force_authenticate(self.admin)
        url = f"/api/students/{self.student.id}/profile/"

        response = self.client.patch(
            url,
            {
                "first_name": "Alexa",
                "admission_number": "adm-100",
                "date_of_birth": "2014-03-14",
                "role": "ADMIN",
                "username": "hacked",
                "guardians": [
                    {"name": "New", "relationship": "Mother", "phone_number": "0722222222"}
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["full_name"], "Alexa Student")
        self.assertEqual([row["name"] for row in response.data["guardians"]], ["New"])
        self.student.refresh_from_db()
        self.assertEqual(self.student.date_of_birth, date(2014, 3, 14))
        self.assertEqual(self.student.role, "STUDENT")
        self.assertEqual(self.student.username, "directory-student")

        # Guardians that aren't mentioned stay as they are
        self.client.patch(url, {"residence": "Nairobi"}, format="json")
        self.assertEqual(self.student.guardians.get().name, "New")

    def test_changing_the_class_keeps_attendance(self):
        self.client.force_authenticate(self.admin)
        url = f"/api/students/{self.student.id}/profile/"
        Attendance.objects.create(
            enrollment=self.enrollment, date=date(2026, 2, 1), status="PRESENT"
        )
        other = SchoolClass.objects.create(name="Grade 6")

        response = self.client.patch(url, {"school_class": other.id})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["school_class"], "Grade 6")
        self.assertEqual(response.data["attendance"]["PRESENT"], 1)
        self.assertEqual(self.student.enrollments.count(), 1)
        self.assertEqual(self.client.patch(url, {"school_class": 999}).status_code, 400)

        # Last year's class is history, so this year gets its own enrollment
        self.year.year = 2025
        self.year.start_date, self.year.end_date = date(2025, 1, 1), date(2025, 12, 31)
        self.year.is_active = False
        self.year.save()
        today = timezone.localdate()
        AcademicYear.objects.create(
            year=today.year,
            start_date=date(today.year, 1, 1),
            end_date=date(today.year, 12, 31),
            is_active=True,
        )
        self.assertTrue(self.client.get(url).data["is_past_class"])
        response = self.client.patch(url, {"school_class": self.school_class.id})
        self.assertEqual(response.data["school_class"], "Grade 5 East")
        self.assertTrue(response.data["is_current_class"])
        self.assertEqual(self.student.enrollments.count(), 2)

    def test_edit_form_can_empty_fields_and_change_the_photo(self):
        self.client.force_authenticate(self.admin)
        url = f"/api/students/{self.student.id}/profile/"
        self.student.date_of_birth = date(2014, 3, 14)
        self.student.save()
        picture = BytesIO()
        Image.new("RGB", (4, 4)).save(picture, "PNG")
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media)

        with override_settings(MEDIA_ROOT=media):
            response = self.client.patch(
                url,
                {
                    "photo": SimpleUploadedFile("a.png", picture.getvalue(), "image/png"),
                    "date_of_birth": "",
                    "phone_number": "",
                    "guardians": json.dumps(
                        [{"name": "New", "relationship": "Mother", "phone_number": "0722222222"}]
                    ),
                },
            )
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.data["photo"])
            self.assertIsNone(response.data["date_of_birth"])
            self.assertFalse(response.data["phone_number"])
            self.assertEqual(len(response.data["guardians"]), 1)
            self.assertIsNone(self.client.patch(url, {"photo": ""}).data["photo"])

    def test_wrong_student_details_are_refused_and_nothing_is_saved(self):
        User.objects.create_user(
            username="other", role="STUDENT", admission_number="ADM-200"
        )
        Guardian.objects.create(
            student=self.student, name="Old", relationship="Parent", phone_number="0711111111"
        )
        self.client.force_authenticate(self.admin)

        for field, value in (
            ("first_name", ""),
            ("admission_number", "adm-200"),
            ("date_of_birth", "2090-01-01"),
            ("phone_number", "hello"),
            ("guardians", [{"name": "No phone", "relationship": "Mother"}]),
        ):
            with self.subTest(field=field):
                response = self.client.patch(
                    f"/api/students/{self.student.id}/profile/",
                    {"residence": "Changed", field: value},
                    format="json",
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(list(response.data), [field])

        self.student.refresh_from_db()
        self.assertEqual(self.student.residence, "")
        self.assertEqual(self.student.guardians.get().name, "Old")

    def test_only_admins_can_edit_a_student(self):
        for user in (self.teacher, self.student):
            self.client.force_authenticate(user)
            response = self.client.patch(
                f"/api/students/{self.student.id}/profile/", {"first_name": "X"}, format="json"
            )
            self.assertEqual(response.status_code, 403)


class AddStudentTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="head", password="test-password", role="ADMIN"
        )
        self.year = AcademicYear.objects.create(
            year=2026, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31)
        )
        self.school_class = SchoolClass.objects.create(name="Grade 5")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.details = {
            "first_name": "Amani",
            "last_name": "Kamau",
            "admission_number": "RX-2026-500",
            "gender": "FEMALE",
        }

    def add(self, **changes):
        # Sent as a form, like the page does
        return self.client.post(
            "/api/students/", {**self.details, **changes}, format="multipart"
        )

    def test_adds_student_with_guardians_and_class(self):
        response = self.add(
            date_of_birth="2014-02-28",
            residence="Ruiru",
            phone_number="+254 712 345 678",
            school_class=self.school_class.pk,
            academic_year=self.year.pk,
            guardians=json.dumps(
                [
                    {"name": "Grace", "relationship": "Mother", "phone_number": "0712345678"},
                    {
                        "name": "Peter",
                        "relationship": "Father",
                        "phone_number": "0722345678",
                        "email": "peter@example.com",
                    },
                ]
            ),
        )

        self.assertEqual(response.status_code, 201, response.data)
        student = User.objects.get(pk=response.data["id"])
        self.assertEqual(student.role, "STUDENT")
        self.assertFalse(student.is_staff or student.is_superuser)
        self.assertEqual(student.date_of_birth, date(2014, 2, 28))
        self.assertEqual(student.guardians.count(), 2)
        enrollment = student.enrollments.get()
        self.assertEqual(enrollment.school_class, self.school_class)
        self.assertEqual(enrollment.academic_year, self.year)
        self.assertEqual(response.data["class_name"], "Grade 5")

    def test_the_new_student_can_log_in(self):
        created = self.add().data
        login = APIClient().post(
            "/api/token/",
            {"username": created["username"], "password": created["password"]},
        )
        self.assertEqual(created["username"], "amani.kamau")
        self.assertEqual(login.status_code, 200)

    def test_class_and_guardians_are_optional(self):
        response = self.add()
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.data["class_name"])
        self.assertEqual(Enrollment.objects.count(), 0)

    def test_same_name_gets_another_username(self):
        self.add()
        second = self.add(admission_number="RX-2026-501")
        self.assertEqual(second.data["username"], "amani.kamau2")

    def test_username_copes_with_accents_spaces_and_other_alphabets(self):
        names = [("Zoë Ann", "O'Brien", "zoeann.obrien"), ("李", "王", "student")]
        for number, (first, last, username) in enumerate(names):
            response = self.add(
                first_name=first, last_name=last, admission_number=f"N-{number}"
            )
            self.assertEqual(response.data["username"], username)

    def test_wrong_details_are_refused_and_nothing_is_saved(self):
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        self.add()
        cases = {
            "admission_number": "rx-2026-500",  # taken, in other capitals
            "first_name": "  ",
            "gender": "OTHER",
            "date_of_birth": tomorrow,
            "phone_number": "call me",
            "photo": SimpleUploadedFile("photo.jpg", b"not a photo"),
            "school_class": 9999,
            "guardians": json.dumps([{"name": "Grace"}]),
        }
        for field, value in cases.items():
            with self.subTest(field=field):
                changes = {"admission_number": "RX-2026-777", field: value}
                response = self.add(**changes)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.data)
        for guardians in ("not json", "5", "[5]", '{"name": "Grace"}'):
            with self.subTest(guardians=guardians):
                response = self.add(admission_number="RX-2026-777", guardians=guardians)
                self.assertEqual(response.status_code, 400)
        self.assertEqual(User.objects.filter(role="STUDENT").count(), 1)

    def test_guardian_errors_say_which_guardian(self):
        good = {"name": "Grace", "relationship": "Mother", "phone_number": "0712345678"}
        response = self.add(guardians=json.dumps([good, {**good, "phone_number": "abc"}]))
        self.assertEqual(response.status_code, 400)
        self.assertIn("phone_number", response.data["guardians"][1])

    def test_class_needs_a_year(self):
        response = self.add(school_class=self.school_class.pk)
        self.assertEqual(response.status_code, 400)
        self.assertIn("academic_year", response.data)

    def test_role_and_staff_cannot_be_sent_in(self):
        response = self.add(role="ADMIN", is_staff="true", is_superuser="true")
        student = User.objects.get(pk=response.data["id"])
        self.assertEqual(student.role, "STUDENT")
        self.assertFalse(student.is_staff or student.is_superuser)

    def test_photo_is_saved(self):
        folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, folder)
        picture = BytesIO()
        Image.new("RGB", (20, 20), "red").save(picture, "PNG")
        with override_settings(MEDIA_ROOT=folder):
            response = self.add(
                photo=SimpleUploadedFile("me.png", picture.getvalue(), "image/png")
            )
            self.assertEqual(response.status_code, 201, response.data)
            self.assertTrue(User.objects.get(pk=response.data["id"]).photo)

    def test_only_admins_can_add_students(self):
        for role in ("TEACHER", "STUDENT"):
            user = User.objects.create_user(username=role, password="x", role=role)
            self.client.force_authenticate(user)
            self.assertEqual(self.add().status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.add().status_code, 401)


class LoginRequiredTests(TestCase):
    """Nothing in the API opens for someone who isn't logged in."""

    def test_every_address_needs_a_login(self):
        client = APIClient()
        checked = 0
        for route in urlpatterns:
            pattern = str(route.pattern)
            if "format" in pattern:
                continue  # the same addresses again, with ".json"
            # Any number will do for "<int:pk>" and "(?P<pk>[^/.]+)"
            path = re.sub(r"<int:\w+>|\(\?P<\w+>[^)]*\)", "1", pattern).strip("^$")
            for method in ("get", "post"):
                with self.subTest(path=path, method=method):
                    response = getattr(client, method)(f"/api/{path}")
                    self.assertEqual(response.status_code, 401)
            checked += 1
        self.assertGreater(checked, 20)


class EnrollStudentsTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="head", password="test-password", role="ADMIN"
        )
        self.students = [
            User.objects.create_user(
                username=f"student{n}", password="x", role="STUDENT", first_name=f"S{n}"
            )
            for n in range(3)
        ]
        self.old_year = AcademicYear.objects.create(
            year=2026, start_date=date(2026, 1, 1), end_date=date(2026, 10, 20)
        )
        self.year = AcademicYear.objects.create(
            year=2027, start_date=date(2027, 1, 2), end_date=date(2027, 10, 30)
        )
        self.grade5 = SchoolClass.objects.create(name="Grade 5")
        self.grade6 = SchoolClass.objects.create(name="Grade 6")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def enroll(self, **changes):
        return self.client.post(
            "/api/enrollments/bulk/",
            {
                "students": [student.pk for student in self.students],
                "school_class": self.grade6.pk,
                "academic_year": self.year.pk,
                **changes,
            },
            format="json",
        )

    def test_enrolls_and_keeps_last_years_class(self):
        Enrollment.objects.create(
            student=self.students[0], school_class=self.grade5, academic_year=self.old_year
        )
        response = self.enroll()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["enrolled"], 3)
        self.assertEqual(Enrollment.objects.filter(academic_year=self.year).count(), 3)
        self.assertEqual(
            Enrollment.objects.get(academic_year=self.old_year).school_class, self.grade5
        )

    def test_one_already_enrolled_stops_everything(self):
        Enrollment.objects.create(
            student=self.students[1], school_class=self.grade5, academic_year=self.year
        )
        response = self.enroll()
        self.assertEqual(response.status_code, 400)
        self.assertIn("S1 is already in Grade 5 for 2027", response.data["detail"])
        self.assertEqual(Enrollment.objects.count(), 1)

    def test_wrong_requests_are_refused(self):
        for changes in (
            {"students": []},
            {"students": "1"},
            {"students": [True]},
            {"students": [self.admin.pk]},  # not a student
            {"students": [9999]},
            {"school_class": None},
            {"school_class": 9999},
            {"school_class": [1]},
            {"academic_year": "abc"},
        ):
            with self.subTest(changes=changes):
                self.assertEqual(self.enroll(**changes).status_code, 400)
        self.assertEqual(Enrollment.objects.count(), 0)

    def arrange(self, *moves, **changes):
        return self.client.post(
            "/api/enrollments/arrange/",
            {
                "academic_year": self.year.pk,
                "moves": [
                    {"student": student.pk, "from": before, "to": after}
                    for student, before, after in moves
                ],
                **changes,
            },
            format="json",
        )

    def places(self):
        return dict(
            Enrollment.objects.filter(academic_year=self.year).values_list(
                "student", "school_class"
            )
        )

    def leavers(self):
        return [row["student"] for row in self.client.get("/api/enrollments/leavers/").data]

    def test_board_saves_every_kind_of_move(self):
        one, two, three = self.students
        five, six = self.grade5.pk, self.grade6.pk
        response = self.arrange((one, None, six), (two, None, five), (three, None, "leaving"))
        self.assertEqual(response.data, {"saved": 3})
        self.assertEqual(self.places(), {one.pk: six, two.pk: five})
        self.assertEqual(self.leavers(), [three.pk])

        # And back again: to another class, to no class, and from leaving to a class
        kept = Enrollment.objects.get(student=two)
        response = self.arrange((one, six, None), (two, five, six), (three, "leaving", five))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.places(), {two.pk: six, three.pk: five})
        self.assertEqual(Enrollment.objects.get(student=two).pk, kept.pk)
        self.assertEqual(self.leavers(), [])

    def test_board_refuses_an_old_view_and_saves_nothing(self):
        one, two, _ = self.students
        self.arrange((one, None, self.grade5.pk))
        response = self.arrange((two, None, self.grade6.pk), (one, None, self.grade6.pk))
        self.assertEqual(response.status_code, 400)
        self.assertIn("S0 was just moved by someone else", response.data["detail"])
        self.assertEqual(self.places(), {one.pk: self.grade5.pk})

    def test_board_keeps_attendance(self):
        one = self.students[0]
        five, six = self.grade5.pk, self.grade6.pk
        self.arrange((one, None, five))
        Attendance.objects.create(
            enrollment=Enrollment.objects.get(student=one),
            date=date(2027, 1, 5),
            status="PRESENT",
            recorded_by=self.admin,
        )
        for place in (None, "leaving"):
            response = self.arrange((one, five, place))
            self.assertEqual(response.status_code, 400)
            self.assertIn("attendance or marks in Grade 5 for 2027", response.data["detail"])
        self.assertEqual(self.arrange((one, five, six)).status_code, 200)
        self.assertEqual(Attendance.objects.get().enrollment.school_class, self.grade6)

    def test_someone_who_got_a_class_after_all_is_not_leaving(self):
        self.arrange((self.students[0], None, "leaving"))
        self.assertEqual(self.enroll().status_code, 201)
        self.assertEqual(self.leavers(), [])

    def test_board_refuses_wrong_requests(self):
        one = self.students[0]
        good = {"student": one.pk, "from": None, "to": self.grade5.pk}
        for changes in (
            {"moves": []},
            {"moves": "1"},
            {"moves": [1]},
            {"moves": [{**good, "student": True}]},
            {"moves": [{**good, "student": self.admin.pk}]},
            {"moves": [{**good, "to": 9999}]},
            {"moves": [{**good, "to": "home"}]},
            {"moves": [{**good, "to": [1]}]},
            {"moves": [{"student": one.pk, "to": self.grade5.pk}]},
            {"moves": [good, good]},
            {"academic_year": "abc"},
        ):
            with self.subTest(changes=changes):
                data = {"moves": [good], **changes}
                self.assertEqual(self.arrange(**data).status_code, 400)
        self.assertEqual(self.places(), {})

    def test_only_admins_can_use_the_board(self):
        for role in ("TEACHER", "STUDENT"):
            user = User.objects.create_user(username=role, password="x", role=role)
            self.client.force_authenticate(user)
            self.assertEqual(
                self.arrange((self.students[0], None, self.grade5.pk)).status_code, 403
            )
            self.assertEqual(self.client.get("/api/enrollments/leavers/").status_code, 403)

    def test_only_admins_can_enroll(self):
        for role in ("TEACHER", "STUDENT"):
            user = User.objects.create_user(username=role, password="x", role=role)
            self.client.force_authenticate(user)
            self.assertEqual(self.enroll().status_code, 403)
        self.assertEqual(Enrollment.objects.count(), 0)


class TeacherDirectoryTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="teacher-directory-admin",
            password="test-password",
            role="ADMIN",
        )
        self.teacher = User.objects.create_user(
            username="teacher-directory-teacher",
            password="test-password",
            role="TEACHER",
            first_name="Morgan",
            last_name="Teacher",
            email="morgan@example.com",
            phone_number="0700000000",
        )
        self.other_teacher = User.objects.create_user(
            username="teacher-directory-other",
            password="test-password",
            role="TEACHER",
            first_name="Alex",
        )
        self.school_class = SchoolClass.objects.create(
            name="Grade 5 East",
            class_teacher=self.teacher,
        )
        self.client = APIClient()

    def test_admin_can_list_teachers_and_view_class_teacher_profile(self):
        self.client.force_authenticate(self.admin)

        list_response = self.client.get("/api/teachers/")
        profile_response = self.client.get(f"/api/teachers/{self.teacher.id}/")

        self.assertEqual(list_response.status_code, 200)
        teacher_summary = next(
            teacher
            for teacher in list_response.data
            if teacher["id"] == self.teacher.id
        )
        self.assertEqual(teacher_summary["name"], "Morgan Teacher")
        self.assertTrue(teacher_summary["is_class_teacher"])
        self.assertEqual(teacher_summary["class_teacher_classes"], ["Grade 5 East"])

        self.assertEqual(profile_response.status_code, 200)
        self.assertEqual(profile_response.data["email"], "morgan@example.com")
        self.assertEqual(
            profile_response.data["class_teacher_classes"], ["Grade 5 East"]
        )
        self.assertTrue(profile_response.data["is_class_teacher"])

    def test_non_admin_cannot_list_or_view_teacher_profiles(self):
        self.client.force_authenticate(self.teacher)

        list_response = self.client.get("/api/teachers/")
        profile_response = self.client.get(f"/api/teachers/{self.other_teacher.id}/")

        self.assertEqual(list_response.status_code, 403)
        self.assertEqual(profile_response.status_code, 403)

    def test_profile_lists_each_subject_once_with_its_class(self):
        year = AcademicYear.objects.create(
            year=2026, start_date=date(2026, 1, 1), end_date=date(2026, 12, 31)
        )
        term = Term.objects.create(
            academic_year=year,
            name="TERM_1",
            start_date=date(2026, 1, 1),
            end_date=date(2026, 4, 1),
        )
        period = Period.objects.create(
            name="Period 1", start_time=time(8, 0), end_time=time(8, 35)
        )
        subject = Subject.objects.create(name="English")
        for day in (1, 2):
            Lesson.objects.create(
                term=term,
                school_class=self.school_class,
                day=day,
                period=period,
                subject=subject,
                teacher=self.teacher,
            )
        self.client.force_authenticate(self.admin)

        response = self.client.get(f"/api/teachers/{self.teacher.id}/")

        self.assertEqual(
            response.data["teaching_assignments"],
            [
                {
                    "class_id": self.school_class.id,
                    "class_name": "Grade 5 East",
                    "subject_id": subject.id,
                    "subject_name": "English",
                }
            ],
        )

    def test_admin_can_edit_a_teacher_but_not_their_role(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/teachers/{self.teacher.id}/",
            {
                "first_name": "Morgana",
                "last_name": "Teacher",
                "phone_number": "0712 345 678",
                "email": "new@example.com",
                "role": "ADMIN",
                "username": "changed",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "Morgana Teacher")
        self.teacher.refresh_from_db()
        self.assertEqual(self.teacher.email, "new@example.com")
        self.assertEqual(self.teacher.phone_number, "0712 345 678")
        self.assertEqual(self.teacher.role, "TEACHER")
        self.assertEqual(self.teacher.username, "teacher-directory-teacher")

    def test_edit_form_fills_in_and_empties_the_optional_fields(self):
        self.client.force_authenticate(self.admin)
        url = f"/api/teachers/{self.teacher.id}/"

        # Sent as a form, like the page does
        filled = {"gender": "FEMALE", "date_of_birth": "1994-03-14", "residence": "Kasarani"}
        response = self.client.patch(url, filled, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["gender_code"], "FEMALE")
        self.assertEqual(response.data["date_of_birth"], date(1994, 3, 14))
        self.assertEqual(response.data["residence"], "Kasarani")

        emptied = {"date_of_birth": "", "residence": "", "photo": ""}
        response = self.client.patch(url, emptied, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["gender_code"], "FEMALE")
        self.assertIsNone(response.data["date_of_birth"])
        self.assertEqual(response.data["residence"], "")
        self.assertIsNone(response.data["photo"])

    def test_what_a_teacher_must_have_cannot_be_emptied(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(
            f"/api/teachers/{self.teacher.id}/",
            {"gender": "", "phone_number": "", "email": "", "date_of_birth": "2999-01-01"},
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            set(response.data), {"gender", "phone_number", "email", "date_of_birth"}
        )

    def test_wrong_teacher_details_are_refused(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/api/teachers/{self.teacher.id}/",
            {"first_name": " ", "phone_number": "abc", "email": "nope"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.data), {"first_name", "phone_number", "email"})
        self.teacher.refresh_from_db()
        self.assertEqual(self.teacher.first_name, "Morgan")

    def test_only_admins_edit_and_only_teachers_are_edited(self):
        changes = {"first_name": "Changed"}
        self.client.force_authenticate(self.teacher)
        own = self.client.patch(f"/api/teachers/{self.teacher.id}/", changes, format="json")
        self.client.force_authenticate(self.admin)
        admin = self.client.patch(f"/api/teachers/{self.admin.id}/", changes, format="json")

        self.assertEqual(own.status_code, 403)
        self.assertEqual(admin.status_code, 404)


class EditClassTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username="edit-admin", role="ADMIN")
        self.teacher = User.objects.create_user(username="edit-teacher", role="TEACHER")
        self.school_class = SchoolClass.objects.create(name="Grade 5")
        SchoolClass.objects.create(name="Grade 6")
        self.url = f"/api/school-classes/{self.school_class.id}/"
        self.client = APIClient()

    def test_admin_can_rename_a_class_and_choose_or_remove_its_teacher(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.url,
            {"name": "Grade 5 East", "class_teacher": self.teacher.id},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.school_class.refresh_from_db()
        self.assertEqual(self.school_class.name, "Grade 5 East")
        self.assertEqual(self.school_class.class_teacher, self.teacher)

        response = self.client.patch(self.url, {"class_teacher": None}, format="json")
        self.assertEqual(response.status_code, 200)
        self.school_class.refresh_from_db()
        self.assertIsNone(self.school_class.class_teacher)

    def test_a_taken_name_and_someone_who_is_not_a_teacher_are_refused(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.url,
            {"name": "Grade 6", "class_teacher": self.admin.id},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.data), {"name", "class_teacher"})

    def test_a_teacher_cannot_edit_a_class(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.patch(self.url, {"name": "Mine"}, format="json")

        self.assertEqual(response.status_code, 403)


class ExaminationReleaseWorkflowTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="exam-admin", password="test-password", role="ADMIN"
        )
        self.math_teacher = User.objects.create_user(
            username="math-teacher", password="test-password", role="TEACHER"
        )
        self.science_teacher = User.objects.create_user(
            username="science-teacher", password="test-password", role="TEACHER"
        )
        self.student_one = User.objects.create_user(
            username="student-one", password="test-password", role="STUDENT"
        )
        self.student_two = User.objects.create_user(
            username="student-two", password="test-password", role="STUDENT"
        )

        self.year = AcademicYear.objects.create(
            year=2026,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            is_active=True,
        )
        self.term = Term.objects.create(
            academic_year=self.year,
            name=Term.TermName.TERM_1,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 4, 30),
        )
        self.school_class = SchoolClass.objects.create(
            name="Grade 4", class_teacher=self.math_teacher
        )
        self.math = Subject.objects.create(name="Mathematics", code="MATH")
        self.science = Subject.objects.create(name="Science", code="SCI")
        self.math_period = Period.objects.create(
            name="Period 1",
            start_time=time(8, 0),
            end_time=time(8, 35),
        )
        self.science_period = Period.objects.create(
            name="Period 2",
            start_time=time(8, 35),
            end_time=time(9, 10),
        )
        Lesson.objects.create(
            term=self.term,
            school_class=self.school_class,
            day=Lesson.Day.MONDAY,
            period=self.math_period,
            subject=self.math,
            teacher=self.math_teacher,
        )
        Lesson.objects.create(
            term=self.term,
            school_class=self.school_class,
            day=Lesson.Day.MONDAY,
            period=self.science_period,
            subject=self.science,
            teacher=self.science_teacher,
        )
        self.enrollment_one = Enrollment.objects.create(
            student=self.student_one,
            school_class=self.school_class,
            academic_year=self.year,
        )
        self.enrollment_two = Enrollment.objects.create(
            student=self.student_two,
            school_class=self.school_class,
            academic_year=self.year,
        )
        self.client = APIClient()

        self.client.force_authenticate(self.admin)
        response = self.client.post(
            "/api/examinations/",
            {
                "title": "Term 1 Assessment",
                "term": self.term.id,
                "school_class": self.school_class.id,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.examination_id = response.data["id"]

    def test_admin_exam_list_includes_result_review_metadata(self):
        response = self.client.get("/api/examinations/")

        self.assertEqual(response.status_code, 200)
        examination = next(
            row for row in response.data if row["id"] == self.examination_id
        )
        self.assertEqual(examination["student_count"], 2)
        self.assertTrue(examination["created_at"])
        self.assertEqual(examination["subjects"][0]["max_score"], "100.00")

    def test_student_keeps_old_exams_after_changing_class(self):
        self._submit_subject(self.math_teacher, "Mathematics", 90, 75)
        self._submit_subject(self.science_teacher, "Science", 80, 95)
        new_class = SchoolClass.objects.create(name="Grade 4 West")
        self.enrollment_one.school_class = new_class
        self.enrollment_one.save()
        newcomer = User.objects.create_user(
            username="newcomer", password="test-password", role="STUDENT"
        )
        Enrollment.objects.create(
            student=newcomer, school_class=new_class, academic_year=self.year
        )

        def look(student):
            self.client.force_authenticate(student)
            exams = self.client.get("/api/examinations/").data
            results = self.client.get(
                "/api/examination-results/", {"examination": self.examination_id}
            )
            return [exam["id"] for exam in exams], results

        # Moving doesn't show results before they are released
        exams, results = look(self.student_one)
        self.assertEqual(exams, [])
        self.assertEqual(results.status_code, 403)

        Examination.objects.filter(pk=self.examination_id).update(
            released_at=timezone.now()
        )
        exams, results = look(self.student_one)
        self.assertEqual(exams, [self.examination_id])
        self.assertEqual(results.status_code, 200)
        self.assertEqual(
            {(row["student_id"], row["percentage"]) for row in results.data["marks"]},
            {(self.student_one.id, "90.00"), (self.student_one.id, "80.00")},
        )

        # Someone who never sat it still can't see it
        exams, results = look(newcomer)
        self.assertEqual(exams, [])
        self.assertEqual(results.status_code, 403)

    def test_marks_roster_includes_student_photo_url_or_none(self):
        self.student_one.photo = "photos/student-one.jpg"
        self.student_one.save(update_fields=["photo"])
        assignment = ExaminationSubject.objects.filter(
            examination_id=self.examination_id
        ).first()

        response = self.client.get(
            f"/api/examination-subjects/{assignment.id}/marks/"
        )

        self.assertEqual(response.status_code, 200)
        students_by_id = {
            student["student_id"]: student for student in response.data["students"]
        }
        self.assertIn(
            f"/api/photos/{self.student_one.id}/?code=",
            students_by_id[self.student_one.id]["photo"],
        )
        self.assertIsNone(students_by_id[self.student_two.id]["photo"])

    def test_admin_can_create_one_exam_for_multiple_classes(self):
        other_class = SchoolClass.objects.create(name="Grade 5")
        for period, subject, teacher in (
            (self.math_period, self.math, self.math_teacher),
            (self.science_period, self.science, self.science_teacher),
        ):
            Lesson.objects.create(
                term=self.term,
                school_class=other_class,
                day=Lesson.Day.TUESDAY,
                period=period,
                subject=subject,
                teacher=teacher,
            )

        response = self.client.post(
            "/api/examinations/",
            {
                "title": "Shared Term 1 Assessment",
                "term": self.term.id,
                "school_classes": [self.school_class.id, other_class.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            {exam["class_name"] for exam in response.data},
            {"Grade 4", "Grade 5"},
        )
        self.assertTrue(all(len(exam["subjects"]) == 2 for exam in response.data))
        self.assertEqual(
            Examination.objects.filter(
                title="Shared Term 1 Assessment", term=self.term
            ).count(),
            2,
        )

    def test_multi_class_exam_creation_fails_without_creating_partial_exams(self):
        other_class = SchoolClass.objects.create(name="Grade 5")
        response = self.client.post(
            "/api/examinations/",
            {
                "title": "Incomplete Term 1 Assessment",
                "term": self.term.id,
                "school_classes": [self.school_class.id, other_class.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(
            Examination.objects.filter(
                title="Incomplete Term 1 Assessment", term=self.term
            ).exists()
        )

    def test_admin_can_edit_exam_group_and_preserve_existing_marks(self):
        other_class = SchoolClass.objects.create(name="Grade 5")
        for period, subject, teacher in (
            (self.math_period, self.math, self.math_teacher),
            (self.science_period, self.science, self.science_teacher),
        ):
            Lesson.objects.create(
                term=self.term,
                school_class=other_class,
                day=Lesson.Day.TUESDAY,
                period=period,
                subject=subject,
                teacher=teacher,
            )
        math_assignment = ExaminationSubject.objects.get(
            examination_id=self.examination_id,
            subject=self.math,
        )
        mark = ExaminationMark.objects.create(
            examination_subject=math_assignment,
            enrollment=self.enrollment_one,
            score=85,
        )

        response = self.client.patch(
            f"/api/examinations/{self.examination_id}/",
            {
                "title": "Updated Term 1 Assessment",
                "term": self.term.id,
                "school_classes": [self.school_class.id, other_class.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 2)
        self.assertEqual(
            {exam["title"] for exam in response.data},
            {"Updated Term 1 Assessment"},
        )
        self.assertTrue(ExaminationMark.objects.filter(pk=mark.pk).exists())

    def test_admin_can_delete_exam_group_and_its_marks(self):
        other_class = SchoolClass.objects.create(name="Grade 5")
        for period, subject, teacher in (
            (self.math_period, self.math, self.math_teacher),
            (self.science_period, self.science, self.science_teacher),
        ):
            Lesson.objects.create(
                term=self.term,
                school_class=other_class,
                day=Lesson.Day.TUESDAY,
                period=period,
                subject=subject,
                teacher=teacher,
            )
        second_exam = self.client.post(
            "/api/examinations/",
            {
                "title": "Term 1 Assessment",
                "term": self.term.id,
                "school_classes": [other_class.id],
            },
            format="json",
        )
        self.assertEqual(second_exam.status_code, 201)
        math_assignment = ExaminationSubject.objects.get(
            examination_id=self.examination_id,
            subject=self.math,
        )
        ExaminationMark.objects.create(
            examination_subject=math_assignment,
            enrollment=self.enrollment_one,
            score=85,
        )

        response = self.client.delete(f"/api/examinations/{self.examination_id}/")

        self.assertEqual(response.status_code, 204)
        self.assertFalse(
            Examination.objects.filter(title="Term 1 Assessment", term=self.term).exists()
        )
        self.assertFalse(ExaminationMark.objects.filter(enrollment=self.enrollment_one).exists())

    def _submit_subject(self, teacher, subject_name, first_score, second_score):
        self.client.force_authenticate(teacher)
        assignments = self.client.get(
            "/api/examination-subjects/",
            {"examination": self.examination_id},
        )
        self.assertEqual(assignments.status_code, 200)
        assignment = next(
            row for row in assignments.data if row["subject_name"] == subject_name
        )
        saved = self.client.put(
            f"/api/examination-subjects/{assignment['id']}/marks/",
            {
                "marks": [
                    {"enrollment": self.enrollment_one.id, "score": first_score},
                    {"enrollment": self.enrollment_two.id, "score": second_score},
                ]
            },
            format="json",
        )
        self.assertEqual(saved.status_code, 200)
        submitted = self.client.post(
            f"/api/examination-subjects/{assignment['id']}/submit/"
        )
        self.assertEqual(submitted.status_code, 200)

    def test_admin_release_waits_for_every_teacher_and_rank_access_is_scoped(self):
        early_release = self.client.post(
            f"/api/examinations/{self.examination_id}/release/",
            {"include_rankings": True},
            format="json",
        )
        self.assertEqual(early_release.status_code, 400)

        self.client.force_authenticate(self.math_teacher)
        assignments = self.client.get(
            "/api/examination-subjects/",
            {"examination": self.examination_id},
        )
        math_assignment = next(
            row for row in assignments.data if row["subject_name"] == "Mathematics"
        )
        self.client.put(
            f"/api/examination-subjects/{math_assignment['id']}/marks/",
            {
                "marks": [
                    {"enrollment": self.enrollment_one.id, "score": 90},
                ]
            },
            format="json",
        )
        incomplete = self.client.post(
            f"/api/examination-subjects/{math_assignment['id']}/submit/"
        )
        self.assertEqual(incomplete.status_code, 400)

        self._submit_subject(self.math_teacher, "Mathematics", 90, 75)
        self.client.force_authenticate(self.admin)
        still_missing = self.client.post(
            f"/api/examinations/{self.examination_id}/release/",
            {"include_rankings": True},
            format="json",
        )
        self.assertEqual(still_missing.status_code, 400)

        self._submit_subject(self.science_teacher, "Science", 80, 95)
        self.client.force_authenticate(self.admin)
        released = self.client.post(
            f"/api/examinations/{self.examination_id}/release/",
            {"include_rankings": True},
            format="json",
        )
        self.assertEqual(released.status_code, 200)

        self.client.force_authenticate(self.student_one)
        student_exams = self.client.get("/api/examinations/")
        self.assertEqual(student_exams.status_code, 200)
        self.assertEqual(
            [row["id"] for row in student_exams.data],
            [self.examination_id],
        )
        student_results = self.client.get(
            "/api/examination-results/",
            {"examination": self.examination_id},
        )
        self.assertEqual(student_results.status_code, 200)
        self.assertNotIn("rankings", student_results.data)
        self.assertTrue(all("subject_rank" not in row for row in student_results.data["marks"]))
        student_history = student_results.data["student_analytics"]["history"]
        self.assertEqual(len(student_history), 1)
        levels = student_results.data["levels"]
        self.assertEqual(levels[0]["points"], len(levels))
        self.assertEqual(levels[-1]["minimum"], 0)
        for mark in student_results.data["marks"]:
            level = next(
                row for row in levels if float(mark["percentage"]) >= row["minimum"]
            )
            self.assertEqual(
                (level["grade"], level["points"]), (mark["grade"], mark["points"])
            )
        current_history = student_history[0]
        self.assertEqual(current_history["student_average_percentage"], "85.00")
        self.assertEqual(current_history["class_average_percentage"], "85.00")
        averages_by_subject = {
            subject["subject_name"]: subject["class_average_percentage"]
            for subject in current_history["subjects"]
        }
        self.assertEqual(
            averages_by_subject,
            {"Mathematics": "82.50", "Science": "87.50"},
        )
        self.assertNotIn("student_id", current_history)

        self.client.force_authenticate(self.math_teacher)
        teacher_results = self.client.get(
            "/api/examination-results/",
            {"examination": self.examination_id},
        )
        self.assertEqual(teacher_results.status_code, 200)
        self.assertEqual(
            {row["subject_name"] for row in teacher_results.data["marks"]},
            {"Mathematics"},
        )
        self.assertNotIn("student_analytics", teacher_results.data)
        self.assertEqual(teacher_results.data["levels"], levels)
        self.assertEqual(
            {row["admission_number"] for row in teacher_results.data["marks"]},
            {self.student_one.admission_number, self.student_two.admission_number},
        )
        ranking_types = {row["type"] for row in teacher_results.data["rankings"]}
        self.assertEqual(ranking_types, {"SUBJECT", "CLASS"})
        self.assertTrue(
            all(
                row["subject_name"] == "Mathematics"
                for row in teacher_results.data["rankings"]
                if row["type"] == "SUBJECT"
            )
        )

        self.client.force_authenticate(self.science_teacher)
        science_results = self.client.get(
            "/api/examination-results/",
            {"examination": self.examination_id},
        )
        self.assertEqual(science_results.status_code, 200)
        self.assertEqual(
            {row["subject_name"] for row in science_results.data["marks"]},
            {"Science"},
        )
        self.assertTrue(
            all(row["type"] == "SUBJECT" for row in science_results.data["rankings"])
        )

    def test_report_cards_give_the_class_teacher_every_subject(self):
        exam = Examination.objects.get(pk=self.examination_id)
        exam.released_at = timezone.now()
        exam.save()
        for exam_subject in exam.exam_subjects.all():
            ExaminationMark.objects.create(
                examination_subject=exam_subject, enrollment=self.enrollment_one, score=70
            )

        def listed(user):
            self.client.force_authenticate(user)
            exams = self.client.get("/api/examinations/", {"report_cards": "true"})
            return [row["id"] for row in exams.data]

        newcomer = User.objects.create_user("newcomer", password="pw", role="TEACHER")
        for class_teacher in (self.math_teacher, newcomer):  # the second teaches nothing
            self.school_class.class_teacher = class_teacher
            self.school_class.save()
            with self.subTest(class_teacher=class_teacher.username):
                self.assertEqual(listed(class_teacher), [exam.pk])
                student = self.client.get(f"/api/report-cards/{exam.pk}/").data["students"][0]
                self.assertEqual(
                    [(row["name"], row["mark"]) for row in student["subjects"]],
                    [("Mathematics", 70.0), ("Science", 70.0)],
                )

        # Teaching in the class isn't enough
        self.assertEqual(listed(self.science_teacher), [])

        # The Results page still has their own subject only
        results = self.client.get("/api/examination-results/", {"examination": exam.pk})
        self.assertEqual({row["subject_name"] for row in results.data["marks"]}, {"Science"})

    def _paper(self, name="Mathematics"):
        return ExaminationSubject.objects.get(
            examination=self.examination_id, subject__name=name
        )

    def _save(self, paper, *rows):
        return self.client.put(
            f"/api/examination-subjects/{paper.pk}/marks/", {"marks": rows}, format="json"
        )

    def test_absent_and_cleared_marks(self):
        paper, one, two = self._paper(), self.enrollment_one.pk, self.enrollment_two.pk
        self.client.force_authenticate(self.math_teacher)

        def sheet():
            data = self.client.get(f"/api/examination-subjects/{paper.pk}/marks/").data
            listed = self.client.get("/api/examinations/").data[0]["subjects"][0]["done"]
            rows = {row["enrollment"]: (row["score"], row["absent"]) for row in data["students"]}
            return rows, listed

        self.assertEqual(
            self._save(paper, {"enrollment": one, "score": 70}).status_code, 200
        )
        # Only the ones in the list change
        self._save(paper, {"enrollment": two, "absent": True})
        self.assertEqual(sheet(), ({one: ("70.00", False), two: ("", True)}, 2))
        self._save(paper, {"enrollment": one, "absent": True}, {"enrollment": two, "score": 5})
        self.assertEqual(sheet(), ({one: ("", True), two: ("5.00", False)}, 2))
        self._save(paper, {"enrollment": one, "score": ""}, {"enrollment": two, "score": ""})
        self.assertEqual(sheet(), ({one: ("", False), two: ("", False)}, 0))
        for score in (101, -1, "x", None):
            with self.subTest(score=score):
                refused = self._save(paper, {"enrollment": one, "score": score})
                self.assertEqual(refused.status_code, 400)

    def test_submitting_with_missing_marks_and_changing_them_again(self):
        paper = self._paper()
        url = f"/api/examination-subjects/{paper.pk}"
        self.client.force_authenticate(self.math_teacher)

        def submit(**data):
            return self.client.post(f"{url}/submit/", data, format="json").status_code

        self.assertEqual(submit(allow_missing=True), 400)  # nothing at all yet
        self._save(paper, {"enrollment": self.enrollment_one.pk, "score": 70})
        self.assertEqual(submit(), 400)
        self.assertEqual(submit(allow_missing=True), 200)
        change = {"enrollment": self.enrollment_two.pk, "absent": True}
        self.assertEqual(self._save(paper, change).status_code, 400)

        self.client.force_authenticate(self.science_teacher)
        self.assertEqual(self.client.post(f"{url}/reopen/").status_code, 404)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post(f"{url}/reopen/").status_code, 403)

        self.client.force_authenticate(self.math_teacher)
        self.assertEqual(self.client.post(f"{url}/reopen/").status_code, 200)
        self.assertEqual(self._save(paper, change).status_code, 200)
        self.assertEqual(submit(), 200)  # an absent student isn't missing

        Examination.objects.update(released_at=timezone.now())
        self.assertEqual(self.client.post(f"{url}/reopen/").status_code, 400)
        paper.refresh_from_db()
        self.assertIsNotNone(paper.submitted_at)

    def test_report_cards_and_comments(self):
        one = self.enrollment_one
        for name, score in (("Mathematics", 70), ("Science", 91)):
            ExaminationMark.objects.create(
                examination_subject=self._paper(name), enrollment=one, score=score
            )
        ExaminationMark.objects.create(
            examination_subject=self._paper(), enrollment=self.enrollment_two, score=40
        )
        for day, status in ((5, "PRESENT"), (6, "LATE"), (7, "ABSENT")):
            Attendance.objects.create(enrollment=one, date=date(2026, 1, day), status=status)
        # In another term
        Attendance.objects.create(enrollment=one, date=date(2026, 6, 1), status="ABSENT")
        url = f"/api/report-cards/{self.examination_id}/"
        comment_url = f"{url}students/{one.pk}/comment/"
        self.client.force_authenticate(self.math_teacher)
        self.assertEqual(self.client.get(url).status_code, 404)  # not released
        Examination.objects.update(released_at=timezone.now())

        def comment(text):
            return self.client.put(comment_url, {"text": text}, format="json").status_code

        self.assertEqual(comment("Good work."), 200)
        data = self.client.get(url).data
        first, second = data["students"]
        self.assertEqual(
            (first["mean"], first["level"], first["points"], first["attendance"]),
            (80.5, "EE", 7, 67),
        )
        self.assertEqual((first["comment"], second["comment"]), ("Good work.", ""))
        self.assertEqual([row["mark"] for row in second["subjects"]], [40.0, None])
        self.assertIsNone(second["attendance"])
        self.assertEqual(data["class_teacher"], "math-teacher")

        self.assertEqual(comment("x" * 301), 400)
        self.client.force_authenticate(self.student_one)
        params = {"examination": self.examination_id}
        own = self.client.get("/api/examination-results/", params).data
        card = {"comment": "Good work.", "attendance": 67}
        self.assertEqual(own["report_cards"], {one.pk: card})
        self.assertEqual(own["class_teacher"], "math-teacher")
        self.client.force_authenticate(self.admin)
        every = self.client.get("/api/examination-results/", params).data["report_cards"]
        self.assertEqual(
            every,
            {one.pk: card, self.enrollment_two.pk: {"comment": "", "attendance": None}},
        )

        for user, expected in (
            (self.student_one, 403), (self.admin, 403), (self.science_teacher, 404)
        ):
            self.client.force_authenticate(user)
            with self.subTest(user=user.username):
                self.assertEqual(self.client.get(url).status_code, expected)
                self.assertEqual(comment("Mine"), expected)

        self.client.force_authenticate(self.math_teacher)
        self.assertEqual(comment("  "), 200)
        self.assertEqual(self.client.get(url).data["students"][0]["comment"], "")

        # Someone without marks has no report card to write on
        ExaminationMark.objects.filter(enrollment=one).delete()
        self.assertEqual(comment("Hello"), 404)

    def test_report_cards_show_the_exam_before(self):
        teacher, one = self.math_teacher, self.enrollment_one
        ExaminationMark.objects.create(
            examination_subject=self._paper(), enrollment=one, score=60
        )
        Examination.objects.update(released_at=timezone.now())
        later = Examination.objects.create(
            title="Later",
            term=self.term,
            school_class=self.school_class,
            created_by=self.admin,
            released_at=timezone.now(),
        )
        paper = ExaminationSubject.objects.create(
            examination=later, subject=self.math, teacher=teacher
        )
        ExaminationMark.objects.create(examination_subject=paper, enrollment=one, score=75)
        self.client.force_authenticate(teacher)
        for exam, last in ((later.pk, 60.0), (self.examination_id, None)):
            row = self.client.get(f"/api/report-cards/{exam}/").data["students"][0]
            self.assertEqual(row["subjects"][0]["last"], last)

    def _school_exam(self, title, scores, released=True, term=None, school_class=None):
        """scores: [(subject, [(enrollment, score out of 100), ...]), ...]"""
        exam = Examination.objects.create(
            title=title,
            term=term or self.term,
            school_class=school_class or self.school_class,
            created_by=self.admin,
            released_at=timezone.now() if released else None,
        )
        for subject, marks in scores:
            paper = ExaminationSubject.objects.create(
                examination=exam, subject=subject, teacher=self.math_teacher
            )
            for enrollment, score in marks:
                ExaminationMark.objects.create(
                    examination_subject=paper, enrollment=enrollment, score=score
                )
        return exam

    def _school(self, exam):
        self.client.force_authenticate(self.admin)
        response = self.client.get(
            "/api/examination-analytics/school/", {"examination": exam.id}
        )
        self.assertEqual(response.status_code, 200)
        return response.data

    def test_an_exams_subjects_are_in_alphabetical_order(self):
        Examination.objects.all().delete()
        art = Subject.objects.create(name="Agriculture")
        # Made in the opposite order, and each with a different number of marks
        self._school_exam(
            "Order",
            [(self.science, []), (self.math, [(self.enrollment_one, 60)]), (art, [])],
        )
        self.client.force_authenticate(self.admin)
        subjects = self.client.get("/api/examinations/").data[0]["subjects"]
        names = [subject["subject_name"] for subject in subjects]
        self.assertEqual(names, sorted(names))
        self.assertEqual([subject["student_count"] for subject in subjects], [0, 1, 0])

    def test_school_analytics_puts_the_classes_of_one_exam_together(self):
        Examination.objects.all().delete()
        one, two = self.enrollment_one, self.enrollment_two
        other_class = SchoolClass.objects.create(name="Grade 9")
        other = Enrollment.objects.create(
            student=User.objects.create_user("other", role="STUDENT", gender="FEMALE"),
            school_class=other_class,
            academic_year=one.academic_year,
        )
        self._school_exam("First", [(self.math, [(one, 60), (two, 40)])])
        self._school_exam("First", [(self.math, [(other, 50)])], school_class=other_class)
        self._school_exam("Hidden", [(self.math, [(one, 1)])], released=False)
        last = self._school_exam(
            "Last", [(self.math, [(one, 90), (two, 50)]), (self.science, [(one, 70)])]
        )
        self._school_exam(
            "Last", [(self.math, [(other, 20)]), (self.science, [])], school_class=other_class
        )

        data = self._school(last)
        self.assertEqual([row["title"] for row in data["sittings"]], ["First", "Last"])
        # The mean of every student's mean: 80, 50 and 20
        self.assertEqual([row["mean"] for row in data["sittings"]], [50.0, 50.0])
        self.assertEqual((data["current"], data["sat"], data["student_count"]), (1, 3, 3))
        self.assertEqual(data["levels"], {"BE": 1, "AE": 1, "ME": 0, "EE": 1})
        first, second = data["classes"]
        self.assertEqual((first["mean"], first["previous"]), (65.0, 50.0))
        self.assertEqual(first["moves"], {"up": 2, "same": 0, "down": 0})
        math, science = first["areas"]
        self.assertEqual((math["mean"], math["previous"]), (70.0, 50.0))
        self.assertEqual(math["trend"], [50.0, 70.0])
        self.assertIsNone(science["previous"])
        # Set for this class, but nobody has a mark
        self.assertIsNone(second["areas"][1]["mean"])
        self.assertEqual(second["moves"], {"up": 0, "same": 0, "down": 1})
        self.assertEqual(data["support"][0]["id"], other.id)
        # Only the subject sat both times: 20 now, 50 before
        self.assertEqual(data["support"][0]["change"], -30.0)
        self.assertEqual(first["top"]["id"], one.id)

    def test_school_analytics_follows_the_students_into_the_next_year(self):
        Examination.objects.all().delete()
        one = self.enrollment_one
        start = self.term.end_date + timedelta(days=300)
        next_year = AcademicYear.objects.create(
            year=one.academic_year.year + 1,
            start_date=start,
            end_date=start + timedelta(days=300),
        )
        term = Term.objects.create(
            academic_year=next_year,
            name="TERM_1",
            start_date=start,
            end_date=start + timedelta(days=60),
        )
        next_class = SchoolClass.objects.create(name="Grade 9")
        moved = Enrollment.objects.create(
            student=one.student, school_class=next_class, academic_year=next_year
        )
        self._school_exam("Final", [(self.math, [(one, 80), (self.enrollment_two, 20)])])
        exam = self._school_exam(
            "Opener", [(self.math, [(moved, 70)])], term=term, school_class=next_class
        )
        row = self._school(exam)["classes"][0]
        # This student's own mark last year, not the one of who was in Grade 9 then
        self.assertEqual((row["previous"], row["areas"][0]["previous"]), (80.0, 80.0))

    def test_school_analytics_are_for_the_admin(self):
        url = "/api/examination-analytics/school/"
        for user in (self.math_teacher, self.student_one):
            self.client.force_authenticate(user)
            response = self.client.get(url, {"examination": self.examination_id})
            self.assertEqual(response.status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(url).status_code, 400)
        self.assertEqual(self.client.get(url, {"examination": 999999}).status_code, 404)
        # An exam without marks doesn't break it
        data = self.client.get(url, {"examination": self.examination_id}).data
        self.assertEqual((data["sat"], data["sittings"][data["current"]]["mean"]), (0, None))

    def _taught(self, user, exam):
        self.client.force_authenticate(user)
        return self.client.get(
            "/api/examination-analytics/teacher/", {"examination": exam.id}
        )

    def test_teacher_analytics_have_their_papers_and_only_the_mean_of_the_others(self):
        Examination.objects.all().delete()
        one, two = self.enrollment_one, self.enrollment_two
        self._school_exam("First", [(self.math, [(one, 60)]), (self.science, [(one, 20)])])
        hidden = self._school_exam("Hidden", [(self.math, [(one, 1)])], released=False)
        exam = self._school_exam(
            "Second", [(self.math, [(one, 80), (two, 40)]), (self.science, [(one, 50)])]
        )
        other_class = SchoolClass.objects.create(name="Grade 6")
        # The same exam in a class whose results are not released yet
        self._school_exam("Second", [(self.math, [])], released=False, school_class=other_class)
        ExaminationSubject.objects.filter(subject=self.science).update(
            teacher=self.science_teacher
        )

        data = self._taught(self.math_teacher, exam).data
        self.assertEqual([row["title"] for row in data["sittings"]], ["First", "Second"])
        self.assertEqual(data["current"], 1)
        (paper,) = data["papers"]
        self.assertEqual((paper["examination"], paper["subject"]), (exam.id, self.math.id))
        self.assertEqual(paper["trend"], [60.0, 60.0])
        # First: (60 + 20) / 2. Second: (80 + 50) / 2 and 40
        self.assertEqual(paper["class_trend"], [40.0, 52.5])
        students = {row["id"]: row for row in paper["students"]}
        self.assertEqual(students[one.id]["trend"], [60.0, 80.0])
        self.assertEqual(students[two.id]["trend"], [None, 40.0])
        self.assertTrue(students[one.id]["grade"])
        # Nothing of each student's other learning areas
        self.assertEqual(
            set(students[one.id]), {"id", "name", "photo", "trend", "grade"}
        )

        # From the first exam, the second is still on the chart
        first = Examination.objects.get(title="First")
        self.assertEqual(self._taught(self.math_teacher, first).data["current"], 0)
        self.assertEqual(self._taught(self.math_teacher, hidden).status_code, 403)

    def test_teacher_analytics_are_for_who_teaches_there(self):
        Examination.objects.all().delete()
        exam = self._school_exam("Final", [(self.math, [(self.enrollment_one, 60)])])
        for user in (self.science_teacher, self.admin, self.student_one):
            self.assertEqual(self._taught(user, exam).status_code, 403)
        # A released exam that nobody sat doesn't break it
        empty = self._school_exam("Empty", [(self.math, [])])
        data = self._taught(self.math_teacher, empty).data
        self.assertIsNone(data["papers"][0]["trend"][data["current"]])
        response = self.client.get("/api/examination-analytics/teacher/")
        self.assertEqual(response.status_code, 400)

    def test_exam_analytics_lists_students_and_deviation_from_previous_exam(self):
        self.school_class.class_teacher = self.math_teacher
        self.school_class.save(update_fields=["class_teacher"])

        def release_exam(title, scores, released=True):
            exam = Examination.objects.create(
                title=title,
                term=self.term,
                school_class=self.school_class,
                created_by=self.admin,
                released_at=timezone.now() if released else None,
            )
            for subject, teacher, max_score, marks in scores:
                exam_subject = ExaminationSubject.objects.create(
                    examination=exam, subject=subject, teacher=teacher, max_score=max_score
                )
                for enrollment, score in marks:
                    ExaminationMark.objects.create(
                        examination_subject=exam_subject, enrollment=enrollment, score=score
                    )
            return exam

        one, two = self.enrollment_one, self.enrollment_two
        self.student_one.photo = "photos/student-one.jpg"
        self.student_one.save(update_fields=["photo"])
        first = release_exam(
            "First",
            [
                (self.math, self.math_teacher, 100, [(one, 60)]),
                (self.science, self.science_teacher, 50, [(one, 40)]),
            ],
        )
        release_exam(
            "Not released", [(self.math, self.math_teacher, 100, [(one, 1)])], released=False
        )
        second = release_exam(
            "Second",
            [
                (self.math, self.math_teacher, 100, [(one, 70), (two, 50)]),
                (self.science, self.science_teacher, 50, [(one, 45)]),
            ],
        )

        def students_seen_by(user, exam):
            self.client.force_authenticate(user)
            response = self.client.get(
                "/api/examination-analytics/", {"examination": exam.id}
            )
            self.assertEqual(response.status_code, 200)
            return response.data, {row["id"]: row for row in response.data["students"]}

        # The class teacher sees every learning area.
        data, students = students_seen_by(self.math_teacher, second)
        self.assertEqual(
            students[one.id]["marks"], {self.math.id: 70.0, self.science.id: 90.0}
        )
        self.assertEqual(set(students[one.id]["grades"]), {self.math.id, self.science.id})
        self.assertIn(
            f"/api/photos/{one.student_id}/?code=", students[one.id]["photo"]
        )
        self.assertIsNone(students[two.id]["photo"])
        self.assertEqual(students[one.id]["total"], 160.0)
        self.assertEqual(students[one.id]["mean"], 80.0)
        self.assertEqual(students[one.id]["deviation"], 10.0)
        self.assertEqual(students[two.id]["marks"], {self.math.id: 50.0})
        self.assertIsNone(students[two.id]["deviation"])
        self.assertEqual(data["subjects"][0]["previous_average_percentage"], 60.0)
        self.assertEqual(
            students[one.id]["previous"], {self.math.id: 60.0, self.science.id: 80.0}
        )
        self.assertEqual(data["levels"][0]["grade"][:2], "EE")
        self.assertFalse(data["is_partial"])

        # Another subject teacher sees only their own.
        data, students = students_seen_by(self.science_teacher, second)
        self.assertEqual([row["name"] for row in data["subjects"]], ["Science"])
        self.assertTrue(data["is_partial"])
        self.assertEqual(students[one.id]["marks"], {self.science.id: 90.0})
        self.assertEqual(students[one.id]["total"], 90.0)
        self.assertEqual(students[one.id]["deviation"], 10.0)
        self.assertIsNone(students[two.id]["total"])

        # Nothing to compare the first exam with.
        _, students = students_seen_by(self.math_teacher, first)
        self.assertIsNone(students[one.id]["deviation"])

        # One student's year: every released exam, whichever one is chosen, oldest first.
        def year_seen_by(user, exam, student):
            self.client.force_authenticate(user)
            return self.client.get(
                "/api/examination-analytics/", {"examination": exam.id, "student": student}
            )

        exams = year_seen_by(self.math_teacher, second, one.id).data["exams"]
        self.assertEqual([exam["title"] for exam in exams], ["First", "Second"])
        self.assertEqual([exam["mean"] for exam in exams], [70.0, 80.0])
        self.assertEqual([exam["total"] for exam in exams], [140.0, 160.0])
        # Beside the class: the other student only had 50 in mathematics
        self.assertEqual(exams[1]["class_marks"], {self.math.id: 60.0, self.science.id: 90.0})
        self.assertEqual(exams[1]["class_mean"], 65.0)
        self.assertEqual(
            set(exams[0]["grades"]), {self.math.id, self.science.id}
        )
        exams = year_seen_by(self.math_teacher, first, one.id).data["exams"]
        self.assertEqual([exam["title"] for exam in exams], ["First", "Second"])

        # A paper the student missed is still listed as set.
        exams = year_seen_by(self.math_teacher, second, two.id).data["exams"]
        self.assertEqual(len(exams), 1)
        self.assertEqual(exams[0]["marks"], {self.math.id: 50.0})
        self.assertEqual(set(exams[0]["subjects"]), {self.math.id, self.science.id})

        # Only the admin also sees the exams that are not released yet.
        Examination.objects.filter(pk=second.pk).update(released_at=None)
        exams = year_seen_by(self.math_teacher, first, one.id).data["exams"]
        self.assertEqual([exam["title"] for exam in exams], ["First"])
        exams = year_seen_by(self.admin, first, one.id).data["exams"]
        self.assertEqual(
            [exam["title"] for exam in exams], ["First", "Not released", "Second"]
        )
        Examination.objects.filter(pk=second.pk).update(released_at=timezone.now())

        # The same limits apply to one student as to the class.
        exams = year_seen_by(self.science_teacher, second, one.id).data["exams"]
        self.assertEqual([exam["marks"] for exam in exams],
                         [{self.science.id: 80.0}, {self.science.id: 90.0}])
        self.assertEqual(exams[1]["class_marks"], {self.science.id: 90.0})
        self.assertEqual(year_seen_by(self.math_teacher, second, 999999).status_code, 404)
        self.assertEqual(year_seen_by(self.math_teacher, second, "x").status_code, 400)
        self.assertEqual(year_seen_by(self.student_one, second, one.id).status_code, 403)


class SchoolYearTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("boss", password="pw", role="ADMIN")
        self.teacher = User.objects.create_user("teach", password="pw", role="TEACHER")
        self.student = User.objects.create_user("amani", password="pw", role="STUDENT")
        self.school_class = SchoolClass.objects.create(name="Grade 6")
        self.year = AcademicYear.objects.create(
            year=2026,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 10, 20),
            is_active=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def plan(self, year=2027, **changes):
        return {
            "year": year,
            "start_date": f"{year}-01-04",
            "end_date": f"{year}-10-22",
            "terms": [
                {"start_date": f"{year}-01-04", "end_date": f"{year}-04-02"},
                {"start_date": f"{year}-04-26", "end_date": f"{year}-07-30"},
                {"start_date": f"{year}-08-23", "end_date": f"{year}-10-22"},
            ],
            **changes,
        }

    def add(self, **changes):
        return self.client.post("/api/academic-years/", self.plan(**changes), format="json")

    def change(self, year, **changes):
        return self.client.put(
            f"/api/academic-years/{year.pk}/", self.plan(year.year, **changes), format="json"
        )

    def test_dates_decide_the_current_year_and_term(self):
        self.add()
        for today, year, term in [
            (date(2025, 12, 1), 2026, None),  # before the first one
            (date(2026, 5, 1), 2026, None),
            (date(2026, 12, 31), 2026, None),  # between two years
            (date(2027, 1, 4), 2027, "TERM_1"),
            (date(2027, 4, 10), 2027, "TERM_1"),  # between two terms
            (date(2027, 4, 26), 2027, "TERM_2"),
            # Not back to 2026, which is still marked active
            (date(2027, 12, 1), 2027, "TERM_3"),
        ]:
            with self.subTest(today=today):
                self.assertEqual(current_academic_year(today).year, year)
                if term:
                    self.assertEqual(current_term(today).name, term)

    def test_adds_a_year_with_its_terms(self):
        response = self.add()
        self.assertEqual(response.status_code, 201)
        year = AcademicYear.objects.get(year=2027)
        self.assertEqual(
            [term.name for term in year.terms.order_by("start_date")],
            ["TERM_1", "TERM_2", "TERM_3"],
        )
        overview = self.client.get("/api/academic-years/overview/").json()
        self.assertEqual([row["year"] for row in overview["years"]], [2027, 2026])
        self.assertEqual(overview["today"], str(timezone.localdate()))
        self.assertEqual(overview["years"][0]["terms"][1]["start_date"], "2027-04-26")

    def test_refuses_dates_that_cannot_be_right(self):
        def terms(number, start, end):
            changed = self.plan()["terms"]
            changed[number] = {"start_date": start, "end_date": end}
            return {"terms": changed}

        for name, changes in {
            "same year": {"year": 2026},
            "ends first": {"end_date": "2027-01-04"},
            "wrong year": {"start_date": "2026-12-28"},
            "overlaps a year": {"year": 2026, "start_date": "2026-10-01"},
            "no terms": {"terms": []},
            "no dates": {"terms": [{}, {}, {}]},
            "not a year": {"year": "next"},
            "term ends first": terms(0, "2027-04-02", "2027-01-04"),
            "term too early": terms(0, "2027-01-03", "2027-04-02"),
            "term too late": terms(2, "2027-08-23", "2027-10-23"),
            "terms overlap": terms(1, "2027-04-02", "2027-07-30"),
            "terms swapped": terms(2, "2027-04-05", "2027-04-20"),
        }.items():
            with self.subTest(name):
                response = self.add(**changes)
                self.assertEqual(response.status_code, 400)
                self.assertIsInstance(response.json()["detail"], str)
        self.assertEqual(AcademicYear.objects.count(), 1)
        self.assertEqual(Term.objects.count(), 0)

    def test_new_dates_keep_what_is_in_the_year(self):
        term = Term.objects.create(
            academic_year=self.year,
            name="TERM_1",
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 30),
        )
        exam = Examination.objects.create(
            title="Opener", term=term, school_class=self.school_class, created_by=self.admin
        )
        enrollment = Enrollment.objects.create(
            student=self.student, school_class=self.school_class, academic_year=self.year
        )
        Attendance.objects.create(enrollment=enrollment, date=date(2026, 1, 2), status="PRESENT")

        response = self.change(self.year)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["students"], 1)
        self.assertEqual(response.json()["attendance_days"], ["2026-01-02"])
        self.assertFalse(response.json()["can_delete"])
        term.refresh_from_db()
        self.assertEqual(term.start_date, date(2026, 1, 4))
        self.assertEqual(self.year.terms.count(), 3)
        exam.refresh_from_db()
        self.assertEqual(exam.term, term)
        self.assertEqual(Attendance.objects.count(), 1)

    def test_deletes_only_an_empty_year(self):
        added = AcademicYear.objects.get(pk=self.add().json()["id"])
        address = f"/api/academic-years/{added.pk}/"
        enrollment = Enrollment.objects.create(
            student=self.student, school_class=self.school_class, academic_year=added
        )
        self.assertEqual(self.client.delete(address).status_code, 400)
        enrollment.delete()
        exam = Examination.objects.create(
            title="Opener",
            term=added.terms.first(),
            school_class=self.school_class,
            created_by=self.admin,
        )
        self.assertEqual(self.client.delete(address).status_code, 400)
        exam.delete()
        self.assertEqual(self.client.delete(address).status_code, 204)
        self.assertEqual(AcademicYear.objects.count(), 1)
        self.assertEqual(Term.objects.count(), 0)

    def test_only_admins_change_years(self):
        address = f"/api/academic-years/{self.year.pk}/"
        for user in (self.teacher, self.student):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get("/api/academic-years/overview/").status_code, 403)
            self.assertEqual(self.add().status_code, 403)
            self.assertEqual(self.change(self.year).status_code, 403)
            self.assertEqual(self.client.delete(address).status_code, 403)
        # A term can't be changed around the rules, not even by an admin
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post("/api/terms/", {}).status_code, 405)
        self.assertEqual(self.client.patch(address, {"year": 2030}).status_code, 405)


class CopyTimetableTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("boss", password="pw", role="ADMIN")
        self.teacher = User.objects.create_user("teach", password="pw", role="TEACHER")
        self.left = User.objects.create_user(
            "gone", password="pw", role="TEACHER", first_name="Jane", last_name="Otieno"
        )
        year = AcademicYear.objects.create(
            year=2026, start_date=date(2026, 1, 1), end_date=date(2026, 10, 20)
        )
        self.old, self.new = (
            Term.objects.create(
                academic_year=year, name=name, start_date=start, end_date=end
            )
            for name, start, end in [
                ("TERM_1", date(2026, 1, 5), date(2026, 3, 30)),
                ("TERM_2", date(2026, 5, 4), date(2026, 7, 30)),
            ]
        )
        self.period = Period.objects.create(
            name="Period 1", start_time=time(8), end_time=time(8, 35)
        )
        Period.objects.create(name="Period 2", start_time=time(8, 35), end_time=time(9, 10))
        self.subject = Subject.objects.create(name="Mathematics")
        self.first = self.lesson("Grade 5", self.teacher, day=1, room="Lab", is_double=True)
        self.lesson("Grade 6", self.left, day=2)
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def lesson(self, class_name, teacher, **fields):
        return Lesson.objects.create(
            term=self.old,
            school_class=SchoolClass.objects.create(name=class_name),
            period=self.period,
            subject=self.subject,
            teacher=teacher,
            **fields,
        )

    def copy(self, source=None, target=None):
        return self.client.post(
            "/api/lessons/copy/",
            {"from": (source or self.old).pk, "to": (target or self.new).pk},
            format="json",
        )

    def test_copies_every_lesson_and_leaves_the_old_ones(self):
        response = self.copy()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.data), 2)
        copied = self.new.lessons.get(school_class=self.first.school_class)
        for field in ["day", "period", "subject", "teacher", "room", "is_double"]:
            self.assertEqual(getattr(copied, field), getattr(self.first, field))
        self.assertEqual(self.old.lessons.count(), 2)

    def test_terms_say_which_year_they_are_in(self):
        terms = self.client.get("/api/terms/").data
        self.assertEqual({term["academic_year"] for term in terms}, {self.old.academic_year_id})

    def test_never_writes_over_a_timetable(self):
        self.copy()
        again = self.copy()
        self.assertEqual(again.status_code, 400)
        self.assertEqual(again.data["detail"], "This term already has lessons.")
        self.assertEqual(self.new.lessons.count(), 2)

    def test_leaves_out_and_lists_lessons_of_teachers_who_left(self):
        self.left.is_active = False
        self.left.save()
        [source] = self.client.get(f"/api/lessons/copy/?to={self.new.pk}").data
        self.assertEqual((source["id"], source["lessons"], source["classes"]), (self.old.pk, 1, 1))
        self.assertEqual(source["skipped"][0]["class_name"], "Grade 6")
        self.assertEqual(source["skipped"][0]["reason"], "Jane Otieno no longer teaches here")
        self.assertEqual(len(self.copy().data), 1)

    def test_refuses_empty_or_unknown_terms(self):
        self.assertEqual(self.copy(source=self.new, target=self.old).status_code, 400)
        Lesson.objects.all().delete()
        self.assertEqual(self.copy().status_code, 400)
        for body in [{}, {"from": "x", "to": self.new.pk}, {"from": self.old.pk, "to": 999}]:
            response = self.client.post("/api/lessons/copy/", body, format="json")
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get("/api/lessons/copy/").status_code, 400)

    def test_only_for_administrators(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.copy().status_code, 403)
        self.assertEqual(
            self.client.get(f"/api/lessons/copy/?to={self.new.pk}").status_code, 403
        )
        self.assertFalse(self.new.lessons.exists())


@override_settings(PRIVATE_ROOT=tempfile.mkdtemp())
class AnnouncementTests(TestCase):
    def setUp(self):
        self.addCleanup(shutil.rmtree, settings.PRIVATE_ROOT, ignore_errors=True)
        self.year = AcademicYear.objects.create(
            year=2026, start_date=date(2026, 1, 1), end_date=date(2099, 12, 31)
        )
        self.next_year = AcademicYear.objects.create(
            year=2100, start_date=date(2100, 1, 1), end_date=date(2100, 12, 31)
        )
        self.old_year = AcademicYear.objects.create(
            year=2025, start_date=date(2025, 1, 1), end_date=date(2025, 12, 31)
        )
        self.boss = self.person("boss", "ADMIN")
        self.teacher = self.person("teach", "TEACHER", first_name="Janet", last_name="Moraa")
        self.other = self.person("other", "TEACHER")
        self.five = SchoolClass.objects.create(name="Grade 5", class_teacher=self.teacher)
        self.six = SchoolClass.objects.create(name="Grade 6", class_teacher=self.other)
        self.empty = SchoolClass.objects.create(name="Grade 7")
        self.ann = self.student("ann", self.five, self.year)
        self.ben = self.student("ben", self.six, self.year)
        self.new = self.student("new", self.five, self.next_year)
        self.left = self.student("left", self.five, self.old_year)

    def person(self, username, role, **fields):
        return User.objects.create_user(username, password="pw", role=role, **fields)

    def student(self, username, school_class, year):
        student = self.person(username, "STUDENT")
        Enrollment.objects.create(
            student=student, school_class=school_class, academic_year=year
        )
        return student

    def as_user(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def send(self, user, audience="EVERYONE", status=201, **fields):
        response = self.as_user(user).post(
            "/api/announcements/",
            {"title": "Trip", "text": "On Friday", "audience": audience, **fields},
        )
        self.assertEqual(response.status_code, status, response.data)
        return response.data

    def test_an_administrator_sees_their_own_recent_work(self):
        url = "/api/profile/activity/"
        self.assertEqual(self.as_user(self.boss).get(url).data, [])
        term = Term.objects.create(
            academic_year=self.year, name="TERM_1",
            start_date=date(2026, 1, 5), end_date=date(2026, 4, 3),
        )
        for school_class in (self.six, self.five):
            Examination.objects.create(
                title="Final", term=term, school_class=school_class, created_by=self.boss
            )
        self.send(self.boss)
        Examination.objects.create(
            title="Other", term=term, school_class=self.five, created_by=self.person("b2", "ADMIN")
        )
        items = self.as_user(self.boss).get(url).data
        self.assertEqual([item["title"] for item in items], ["Trip", "Final"])
        self.assertEqual(items[1]["term_label"], "Term 1 2026")
        self.assertEqual(items[1]["classes"], ["Grade 5", "Grade 6"])
        for user in (self.teacher, self.ann):
            self.assertEqual(self.as_user(user).get(url).status_code, 403)

    def titles(self, user):
        items = self.as_user(user).get("/api/announcements/").data["items"]
        return [item["title"] for item in items]

    def unread(self, user):
        return self.as_user(user).get("/api/announcements/unread/").data

    def pdf(self, name="Letter.pdf", content=b"%PDF-1.4 hello"):
        return SimpleUploadedFile(name, content)

    def receivers(self):
        people = [self.teacher, self.other, self.ann, self.ben, self.new, self.left]
        return {user.username for user in people if self.titles(user)}

    def test_search(self):
        self.send(self.boss, title="Fees", text="Pay before Friday")
        self.send(self.boss, "TEACHERS", title="Staff meeting", text="At noon")
        self.send(self.teacher, "CLASSES", classes=[self.five.pk], title="Swimming")

        def search(user, words):
            answer = self.as_user(user).get("/api/announcements/", {"q": words})
            return [item["title"] for item in answer.data["items"]]

        self.assertEqual(search(self.ann, "FEES"), ["Fees"])
        self.assertEqual(search(self.ann, "before fri"), ["Fees"])
        self.assertEqual(search(self.ann, "janet moraa"), ["Swimming"])
        self.assertEqual(search(self.ann, "school office"), ["Fees"])
        self.assertEqual(search(self.ann, "meeting"), [])  # not sent to students
        self.assertEqual(search(self.ann, "%"), [])
        self.assertEqual(len(search(self.ann, " ")), 2)

        self.boss.first_name = "Grace"
        self.boss.save()
        self.assertEqual(search(self.ann, "grace"), [])

    def test_each_audience_reaches_the_right_people(self):
        everyone = self.send(self.boss)
        self.assertEqual(self.receivers(), {"teach", "other", "ann", "ben", "new"})
        self.assertEqual((everyone["read"], everyone["of"]), (0, 5))
        Announcement.objects.all().delete()

        self.assertEqual(self.send(self.boss, "TEACHERS")["of"], 2)
        self.assertEqual(self.receivers(), {"teach", "other"})
        Announcement.objects.all().delete()

        self.assertEqual(self.send(self.boss, "STUDENTS")["of"], 3)
        self.assertEqual(self.receivers(), {"ann", "ben", "new"})
        Announcement.objects.all().delete()

        self.assertEqual(self.send(self.boss, "CLASSES", classes=[self.five.pk])["of"], 1)
        self.assertEqual(self.receivers(), {"ann"})

    def test_the_form_says_the_same_numbers(self):
        numbers = self.as_user(self.boss).get("/api/announcements/recipients/").data
        self.assertEqual((numbers["teachers"], numbers["students"]), (2, 3))
        self.assertEqual([c["students"] for c in numbers["classes"]], [1, 1, 0])
        own = self.as_user(self.teacher).get("/api/announcements/recipients/").data
        self.assertEqual([c["name"] for c in own["classes"]], ["Grade 5"])
        self.assertEqual(
            self.as_user(self.ann).get("/api/announcements/recipients/").status_code, 403
        )

    def test_a_class_teacher_only_sends_to_their_own_class(self):
        sent = self.send(self.teacher, "CLASSES", classes=[self.five.pk])
        self.assertTrue(sent["is_mine"])
        self.assertEqual(self.receivers(), {"teach", "ann"})
        self.send(self.teacher, "CLASSES", 400, classes=[self.six.pk])
        self.send(self.teacher, "CLASSES", 400, classes=[self.five.pk, self.six.pk])
        self.send(self.teacher, "CLASSES", 400)
        for audience in ["EVERYONE", "TEACHERS", "STUDENTS"]:
            self.send(self.teacher, audience, 400)
        self.send(self.ann, "EVERYONE", 403)
        shown = self.as_user(self.ann).get("/api/announcements/").data["items"][0]
        self.assertEqual(shown["sender"], "Janet Moraa")
        self.assertNotIn("of", shown)

    def test_checks_what_it_is_sent(self):
        self.send(self.boss, status=400, title=" ")
        self.send(self.boss, status=400, text="")
        self.send(self.boss, status=400, title="x" * 81)
        self.send(self.boss, "NOBODY", 400)
        self.send(self.boss, "CLASSES", 400)
        self.send(self.boss, "CLASSES", 400, classes=[self.empty.pk])
        self.send(self.boss, status=400, until=timezone.localdate() - timedelta(days=1))
        self.assertFalse(Announcement.objects.exists())

    def test_reading_counts_once_and_only_for_who_received_it(self):
        sent = self.send(self.boss, "CLASSES", classes=[self.five.pk])
        self.assertEqual(self.unread(self.ann)["count"], 1)
        self.assertEqual(self.unread(self.ann)["latest"]["id"], sent["id"])
        self.assertEqual(self.unread(self.ben), {"count": 0, "latest": None})
        for user in [self.ann, self.ann, self.ben, self.teacher, self.boss]:
            self.as_user(user).post(f"/api/announcements/{sent['id']}/read/")
        self.assertEqual(self.unread(self.ann)["count"], 0)
        now = self.as_user(self.boss).get(f"/api/announcements/{sent['id']}/").data
        self.assertEqual((now["read"], now["of"]), (1, 1))

    def test_who_joins_later_sees_only_the_old_ones_that_still_matter(self):
        User.objects.update(date_joined=timezone.now() - timedelta(days=30))
        today = timezone.localdate()
        plain = self.send(self.boss, title="Plain", file=self.pdf())
        self.send(self.boss, title="Pinned")
        self.send(self.boss, title="Lasts", until=today)
        self.send(self.boss, title="Ended")
        self.send(self.teacher, "CLASSES", classes=[self.five.pk], title="Class")
        Announcement.objects.update(created_at=timezone.now() - timedelta(days=9))
        Announcement.objects.filter(title="Pinned").update(pinned=True)
        Announcement.objects.filter(title="Ended").update(
            pinned=True, until=today - timedelta(days=1)
        )
        late_teacher = self.person("late-teacher", "TEACHER")
        late_student = self.student("late-student", self.five, self.year)
        for user in [late_teacher, late_student]:
            self.assertEqual(set(self.titles(user)), {"Pinned", "Lasts"})
            self.assertEqual(self.unread(user)["count"], 0)
            # Not with its address either
            path = f"/api/announcements/{plain['id']}/"
            self.assertEqual(self.as_user(user).get(path).status_code, 404)
            self.assertEqual(self.as_user(user).get(f"{path}file/").status_code, 404)
        self.other.refresh_from_db()
        self.assertIn("Plain", self.titles(self.other))

        # "Read by 0 of": 5 people were here before, 2 came later
        items = self.as_user(self.boss).get("/api/announcements/").data["items"]
        self.assertEqual(
            {item["title"]: item["of"] for item in items},
            {"Plain": 5, "Pinned": 7, "Lasts": 7, "Ended": 5, "Class": 1},
        )

        self.send(self.boss, title="After")
        self.assertEqual(self.unread(late_teacher)["count"], 1)
        self.assertIn("After", self.titles(late_student))

    def test_after_its_last_day_only_the_sender_still_sees_it(self):
        sent = self.send(self.teacher, "CLASSES", classes=[self.five.pk])
        self.as_user(self.teacher).post(
            f"/api/announcements/{sent['id']}/pin/", {"pinned": True}, format="json"
        )
        Announcement.objects.update(until=timezone.localdate())
        self.assertEqual(self.titles(self.ann), ["Trip"])
        Announcement.objects.update(until=timezone.localdate() - timedelta(days=1))
        self.assertEqual(self.titles(self.ann), [])
        self.assertEqual(self.unread(self.ann)["count"], 0)
        kept = self.as_user(self.teacher).get("/api/announcements/").data["items"][0]
        self.assertTrue(kept["has_ended"])
        self.assertFalse(kept["is_pinned"])
        # Another change is fine without a new day
        response = self.as_user(self.teacher).patch(
            f"/api/announcements/{sent['id']}/",
            {"title": "Trip 2", "until": kept["until"]},
        )
        self.assertEqual(response.status_code, 200)

    def test_only_the_sender_and_the_office_can_change_it(self):
        sent = self.send(self.teacher, "CLASSES", classes=[self.five.pk])
        path = f"/api/announcements/{sent['id']}/"
        office = self.send(self.boss)
        self.assertEqual(
            self.as_user(self.teacher).delete(f"/api/announcements/{office['id']}/").status_code,
            403,
        )
        self.assertEqual(self.as_user(self.ann).patch(path, {"title": "x"}).status_code, 403)
        # They can't see it at all
        self.assertEqual(self.as_user(self.other).delete(path).status_code, 404)
        self.assertEqual(self.as_user(self.other).get(path).status_code, 404)

        same = self.as_user(self.teacher).patch(path, {"title": "Trip", "until": "2090-01-01"})
        self.assertFalse(same.data["is_edited"])
        changed = self.as_user(self.boss).patch(
            path, {"text": "On\r\nMonday", "audience": "EVERYONE", "until": ""}
        ).data
        self.assertEqual(changed["text"], "On\nMonday")
        self.assertTrue(changed["is_edited"])
        self.assertIsNone(changed["until"])
        self.assertEqual(changed["audience"], "CLASSES")
        self.assertEqual(self.as_user(self.teacher).delete(path).status_code, 204)

    def test_one_pin_for_the_office_and_one_for_each_teacher(self):
        def pin(user, sent, pinned=True):
            return self.as_user(user).post(
                f"/api/announcements/{sent['id']}/pin/", {"pinned": pinned}, format="json"
            )

        first = self.send(self.boss, title="First")
        second = self.send(self.boss, title="Second")
        own = self.send(self.teacher, "CLASSES", classes=[self.five.pk], title="Own")
        self.assertEqual(self.titles(self.ann), ["Own", "Second", "First"])
        pin(self.boss, first)
        self.assertEqual(self.titles(self.ann), ["First", "Own", "Second"])
        pin(self.teacher, own)
        self.assertEqual(self.titles(self.ann), ["Own", "First", "Second"])
        pin(self.boss, second)
        self.assertEqual(self.titles(self.ann), ["Own", "Second", "First"])
        pin(self.boss, second, False)
        self.assertEqual(Announcement.objects.filter(pinned=True).count(), 1)
        self.assertEqual(pin(self.ann, first).status_code, 403)

    def test_a_file_opens_only_for_who_received_it(self):
        sent = self.send(
            self.boss, "CLASSES", classes=[self.five.pk], file=self.pdf("Trip letter.pdf")
        )
        self.assertEqual(sent["file"], "Trip letter.pdf")
        path = f"/api/announcements/{sent['id']}/file/"
        opened = self.as_user(self.ann).get(path)
        self.assertEqual(b"".join(opened.streaming_content), b"%PDF-1.4 hello")
        self.assertEqual(opened["Content-Type"], "application/pdf")
        opened.close()
        self.assertEqual(self.as_user(self.ben).get(path).status_code, 404)
        self.assertEqual(APIClient().get(path).status_code, 401)

        stored = Path(settings.PRIVATE_ROOT)
        self.assertEqual(len(list(stored.iterdir())), 1)
        change = f"/api/announcements/{sent['id']}/"
        photo = BytesIO()
        Image.new("RGB", (2, 2)).save(photo, "PNG")
        new = self.as_user(self.boss).patch(
            change, {"file": SimpleUploadedFile("Map.png", photo.getvalue())}
        ).data
        self.assertEqual((new["file"], new["is_edited"]), ("Map.png", True))
        self.assertEqual([f.suffix for f in stored.iterdir()], [".png"])
        gone = self.as_user(self.boss).patch(change, {"remove_file": True}).data
        self.assertEqual(gone["file"], "")
        self.assertEqual(list(stored.iterdir()), [])
        self.assertEqual(self.as_user(self.ann).get(path).status_code, 404)

    def test_deleting_it_deletes_the_file(self):
        sent = self.send(self.boss, file=self.pdf())
        self.as_user(self.boss).delete(f"/api/announcements/{sent['id']}/")
        self.assertEqual(list(Path(settings.PRIVATE_ROOT).iterdir()), [])

    def test_only_takes_real_pdfs_and_photos(self):
        page = b"<html><script>alert(1)</script></html>"
        self.send(self.boss, status=400, file=self.pdf("page.pdf", page))
        self.send(self.boss, status=400, file=self.pdf("photo.png", page))
        gif = BytesIO()
        Image.new("P", (2, 2)).save(gif, "GIF")
        self.send(self.boss, status=400, file=self.pdf("photo.png", gif.getvalue()))
        big = self.send(
            self.boss, status=400, file=self.pdf(content=b"%PDF-" + b"0" * 5 * 1024 * 1024)
        )
        self.assertEqual(big["detail"], "The file is larger than 5 MB")

    def test_a_long_list_comes_in_parts_without_a_query_for_each(self):
        Announcement.objects.bulk_create(
            Announcement(
                title=str(n), text="x", audience="EVERYONE", from_office=True,
                academic_year=self.year,
            )
            for n in range(60)
        )
        with CaptureQueriesContext(connection) as queries:
            first = self.as_user(self.boss).get("/api/announcements/").data
        self.assertLess(len(queries), 10)
        self.assertEqual((len(first["items"]), first["more"]), (50, True))
        two = self.as_user(self.boss).get("/api/announcements/?take=2").data
        self.assertEqual(len(two["items"]), 2)
        rest = self.as_user(self.boss).get("/api/announcements/?skip=50").data
        self.assertEqual((len(rest["items"]), rest["more"]), (10, False))


class AttendanceYearTests(TestCase):
    """A class can have students for two years at once: this one and the next."""

    def setUp(self):
        self.teacher = User.objects.create_user(
            username="year-teacher", password="test-password", role="TEACHER"
        )
        self.school_class = SchoolClass.objects.create(
            name="Grade 5", class_teacher=self.teacher
        )
        self.enrollments = {}
        for year in (2025, 2026):
            student = User.objects.create_user(
                username=f"student-{year}", password="test-password", role="STUDENT"
            )
            self.enrollments[year] = Enrollment.objects.create(
                student=student,
                school_class=self.school_class,
                academic_year=AcademicYear.objects.create(
                    year=year, start_date=date(year, 1, 5), end_date=date(year, 10, 30)
                ),
            )
        self.client = APIClient()
        self.client.force_authenticate(self.teacher)

    def test_a_day_lists_only_the_students_of_its_school_year(self):
        for day, year in (
            ("2025-10-16", 2025),
            ("2026-01-04", 2025),
            ("2026-01-05", 2026),
        ):
            with self.subTest(day=day):
                response = self.client.get(
                    "/api/enrollments/",
                    {"school_class": self.school_class.id, "date": day},
                )
                self.assertEqual(
                    [item["id"] for item in response.data], [self.enrollments[year].id]
                )

    def test_the_list_has_the_photos(self):
        student = self.enrollments[2025].student
        student.photo = "photos/me.jpg"
        student.save()
        photos = {
            row["student"]: row["photo"] for row in self.client.get("/api/enrollments/").data
        }
        self.assertIn(f"/api/photos/{student.pk}/?code=", photos[student.pk])
        self.assertIsNone(photos[self.enrollments[2026].student_id])

    def test_a_wrong_date_is_refused(self):
        response = self.client.get("/api/enrollments/", {"date": "16 October"})
        self.assertEqual(response.status_code, 400)

    def test_attendance_is_only_saved_for_students_of_that_year(self):
        def save(year):
            return self.client.post(
                "/api/attendance/bulk/",
                {
                    "date": "2026-01-02",
                    "records": [
                        {"enrollment": self.enrollments[year].id, "status": "PRESENT"}
                    ],
                },
                format="json",
            )

        self.assertEqual(save(2026).status_code, 400)
        self.assertFalse(Attendance.objects.exists())
        self.assertEqual(save(2025).status_code, 200)
        self.assertEqual(Attendance.objects.count(), 1)


class AdminAttendanceTests(TestCase):
    """The admin's Attendance page. 16 October 2026 is a Friday."""

    DAY = "2026-10-16"

    def setUp(self):
        self.admin = User.objects.create_user(
            username="office", password="test-password", role="ADMIN"
        )
        self.teacher = User.objects.create_user(
            username="day-teacher", password="test-password", role="TEACHER",
            first_name="Ruth", last_name="Naliaka",
        )
        self.grade5 = SchoolClass.objects.create(name="Grade 5", class_teacher=self.teacher)
        self.grade6 = SchoolClass.objects.create(name="Grade 6")
        years = {
            number: AcademicYear.objects.create(
                year=number, start_date=date(number, 1, 5), end_date=date(number, 10, 30)
            )
            for number in (2025, 2026)
        }
        Term.objects.create(
            academic_year=years[2026], name="TERM_3",
            start_date=date(2026, 9, 1), end_date=date(2026, 10, 30),
        )
        self.enrollments = []
        for index, year in enumerate((2026, 2026, 2026, 2025)):
            student = User.objects.create_user(
                username=f"pupil-{index}", password="test-password", role="STUDENT"
            )
            self.enrollments.append(
                Enrollment.objects.create(
                    student=student, school_class=self.grade5, academic_year=years[year]
                )
            )
        Guardian.objects.create(
            student=self.enrollments[1].student, name="Mary", relationship="Mother",
            phone_number="0700 000 001",
        )
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def mark(self, index, status, day=DAY, **extra):
        return Attendance.objects.create(
            enrollment=self.enrollments[index], date=day, status=status,
            recorded_by=self.teacher, **extra,
        )

    def get(self, day=DAY):
        return self.client.get("/api/admin/attendance/", {"date": day})

    def save(self, user, *records, day=DAY):
        client = APIClient()
        client.force_authenticate(user)
        return client.post(
            "/api/attendance/bulk/", {"date": day, "records": list(records)}, format="json"
        )

    def test_only_for_admins(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.get().status_code, 403)
        url = f"/api/admin/attendance/classes/{self.grade5.id}/"
        self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.get().status_code, 401)

    def test_one_day(self):
        self.mark(0, "PRESENT")
        self.mark(1, "ABSENT")
        data = self.get().json()
        grade5, grade6 = data["classes"]
        self.assertEqual(grade5["teacher"], "Ruth Naliaka")
        self.assertEqual(grade5["students"], 3)
        self.assertEqual(
            grade5["counts"], {"PRESENT": 1, "ABSENT": 1, "LATE": 0, "EXCUSED": 0}
        )
        self.assertEqual((grade6["teacher"], grade6["students"]), (None, 0))
        [away] = data["away"]
        self.assertEqual(away["status"], "ABSENT")
        self.assertEqual(away["parent"], {"name": "Mary", "phone": "0700 000 001"})
        self.assertEqual(data["days"], [{"date": self.DAY, "rate": 50.0}])
        self.assertEqual(data["weeks"], [{"date": "2026-10-12", "rate": 50.0}])

    def test_wrong_and_future_days_are_refused(self):
        self.assertEqual(self.get("16 October").status_code, 400)
        tomorrow = timezone.localdate() + timedelta(days=1)
        self.assertEqual(self.get(tomorrow.isoformat()).status_code, 400)

    def test_the_trend_has_ten_school_days_with_the_chosen_one(self):
        for offset in range(21):  # three weeks, from Monday 21 September
            self.mark(0, "PRESENT", day=date(2026, 9, 21) + timedelta(days=offset))
        days = [item["date"] for item in self.get("2026-10-09").json()["days"]]
        self.assertEqual((len(days), days[0], days[-1]), (10, "2026-09-28", "2026-10-09"))
        days = [item["date"] for item in self.get("2026-09-22").json()["days"]]
        self.assertEqual((len(days), days[0]), (10, "2026-09-22"))
        # Nobody was marked on this one
        self.assertIn({"date": "2026-10-12", "rate": None}, self.get("2026-10-12").json()["days"])

    def test_one_class(self):
        self.mark(0, "LATE")
        url = f"/api/admin/attendance/classes/{self.grade5.id}/"
        data = self.client.get(url, {"date": self.DAY}).json()
        self.assertEqual([s["status"] for s in data["students"]], ["LATE", None, None])
        self.assertEqual(data["marked_by"], [{"name": "Ruth Naliaka", "at": None}])
        self.save(self.admin, {"enrollment": self.enrollments[1].id, "status": "ABSENT"})
        data = self.client.get(url, {"date": self.DAY}).json()
        self.assertEqual([who["name"] for who in data["marked_by"]], ["Ruth Naliaka", "you"])
        self.assertIsNotNone(data["marked_by"][1]["at"])
        self.assertEqual(self.client.get("/api/admin/attendance/classes/999/").status_code, 404)

    def test_who_marked_it_stays_when_nothing_changes(self):
        pupils = [{"enrollment": item.id, "status": "PRESENT"} for item in self.enrollments[:2]]
        first = self.save(self.teacher, *pupils).json()["saved_at"]
        again = self.save(self.admin, pupils[0], {**pupils[1], "status": "LATE"}).json()
        url = f"/api/admin/attendance/classes/{self.grade5.id}/"
        self.assertEqual(
            self.client.get(url, {"date": self.DAY}).json()["marked_by"],
            [{"name": "Ruth Naliaka", "at": first}, {"name": "you", "at": again["saved_at"]}],
        )

    def test_no_attendance_in_the_weekend(self):
        pupil = {"enrollment": self.enrollments[0].id, "status": "PRESENT"}
        for day in ("2026-10-17", "2026-10-18"):
            with self.subTest(day=day):
                response = self.save(self.teacher, pupil, day=day)
                self.assertEqual(response.status_code, 400)
                self.assertIn("no school", response.json()["detail"])
                single = self.client.post(
                    "/api/attendance/", {**pupil, "date": day}, format="json"
                )
                self.assertEqual(single.status_code, 400)
                with self.assertRaises(ValidationError):
                    Attendance(
                        enrollment=self.enrollments[0], date=date.fromisoformat(day),
                        status="PRESENT",
                    ).full_clean()
        self.assertFalse(Attendance.objects.exists())

    def test_a_reason_stays_until_the_status_changes(self):
        record = self.mark(1, "ABSENT")
        response = self.client.patch(
            f"/api/attendance/{record.id}/", {"reason": "Sick"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        record.refresh_from_db()
        self.assertEqual((record.reason, record.recorded_by), ("Sick", self.teacher))

        pupil = {"enrollment": self.enrollments[1].id}
        for status, sent, expected in (
            ("ABSENT", {"reason": ""}, "Sick"),
            ("PRESENT", {"reason": ""}, ""),
            ("EXCUSED", {"reason": "Travel"}, "Travel"),
            ("EXCUSED", {}, "Travel"),
            ("EXCUSED", {"reason": ""}, ""),
        ):
            with self.subTest(status=status, sent=sent):
                self.assertEqual(
                    self.save(self.teacher, {**pupil, "status": status, **sent}).status_code, 200
                )
                record.refresh_from_db()
                self.assertEqual(record.reason, expected)


class StudentDashboardTests(TestCase):
    """5 October 2026 is a Monday. Grade 5 in 2026, then Grade 6 in 2027."""

    def setUp(self):
        self.student = User.objects.create_user("amos", password="pw", role="STUDENT")
        self.mate = User.objects.create_user("mate", password="pw", role="STUDENT")
        self.teacher = User.objects.create_user(
            "ruth", password="pw", role="TEACHER", first_name="Ruth", last_name="Naliaka"
        )
        self.grade5 = SchoolClass.objects.create(name="Grade 5")
        self.grade6 = SchoolClass.objects.create(name="Grade 6")
        self.terms = {}
        self.enrollments = {}
        for number, terms in {
            2026: [("TERM_2", date(2026, 5, 4), date(2026, 7, 31)),
                   ("TERM_3", date(2026, 8, 31), date(2026, 10, 23))],
            2027: [("TERM_1", date(2027, 1, 4), date(2027, 4, 2))],
        }.items():
            year = AcademicYear.objects.create(
                year=number, start_date=terms[0][1], end_date=terms[-1][2]
            )
            for name, start, end in terms:
                self.terms[number, name] = Term.objects.create(
                    academic_year=year, name=name, start_date=start, end_date=end
                )
            self.enrollments[number] = Enrollment.objects.create(
                student=self.student, academic_year=year,
                school_class=self.grade5 if number == 2026 else self.grade6,
            )
        self.periods = [
            Period.objects.create(
                name=name, start_time=start, end_time=end, is_lesson=name != "Break"
            )
            for name, start, end in [
                ("Period 1", time(8, 20), time(8, 55)),
                ("Period 2", time(8, 55), time(9, 30)),
                ("Break", time(9, 30), time(10, 0)),
                ("Period 3", time(10, 0), time(10, 35)),
            ]
        ]
        self.math = Subject.objects.create(name="Mathematics")
        self.cre = Subject.objects.create(name="CRE")
        self.client = APIClient()
        self.client.force_authenticate(self.student)

    def lesson(self, day, period, subject=None, term=(2026, "TERM_3"), **fields):
        return Lesson.objects.create(
            term=self.terms[term], day=day, period=self.periods[period],
            school_class=self.grade5 if term[0] == 2026 else self.grade6,
            subject=subject or self.math, teacher=self.teacher, **fields,
        )

    def exam(self, title, term, marks, released=True, enrollment=None):
        exam = Examination.objects.create(
            title=title, term=self.terms[term], school_class=self.grade5,
            released_at=timezone.now() if released else None,
            created_by=self.teacher,
        )
        for subject, score in marks.items():
            paper = ExaminationSubject.objects.create(
                examination=exam, subject=subject, teacher=self.teacher, max_score=50
            )
            ExaminationMark.objects.create(
                examination_subject=paper, score=score,
                enrollment=enrollment or self.enrollments[2026],
            )

    def get(self, *day):
        with patch("django.utils.timezone.localdate", return_value=date(*day)):
            response = self.client.get("/api/student/dashboard/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def days(self, *day):
        return [item["date"] for item in self.get(*day)["days"]]

    def test_only_for_students(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get("/api/student/dashboard/").status_code, 403)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/student/dashboard/").status_code, 401)

    def test_nothing_yet(self):
        self.assertEqual(
            self.get(2026, 10, 5), {"days": [], "results": None, "attendance": None}
        )

    def test_lessons_in_order_with_their_times(self):
        self.lesson(1, 3, self.cre)
        self.lesson(1, 0, is_double=True)
        lessons = self.get(2026, 10, 5)["days"][0]["lessons"]
        self.assertEqual(
            [(item["subject"], item["start"], item["end"]) for item in lessons],
            [("Mathematics", "08:20", "09:30"), ("CRE", "10:00", "10:35")],
        )
        self.assertEqual(lessons[0]["teacher"], "Ruth Naliaka")

    def test_double_lesson_stops_at_a_break(self):
        self.lesson(1, 1, is_double=True)
        self.assertEqual(self.get(2026, 10, 5)["days"][0]["lessons"][0]["end"], "09:30")

    def test_today_and_the_next_day_with_lessons(self):
        self.lesson(1, 0)
        self.lesson(4, 0)
        self.assertEqual(self.days(2026, 10, 5), ["2026-10-05", "2026-10-08"])
        self.assertEqual(self.days(2026, 10, 6), ["2026-10-08"])
        self.assertEqual(self.days(2026, 10, 8), ["2026-10-08", "2026-10-12"])
        self.assertEqual(self.days(2026, 10, 10), ["2026-10-12"])

    def test_same_weekday_next_week(self):
        self.lesson(1, 0)
        self.assertEqual(self.days(2026, 10, 5), ["2026-10-05", "2026-10-12"])

    def test_after_the_last_day_comes_the_next_terms_class(self):
        self.lesson(5, 0)
        self.lesson(1, 0, self.cre, term=(2027, "TERM_1"))
        self.assertEqual(self.days(2026, 10, 23), ["2026-10-23", "2027-01-04"])
        days = self.get(2027, 1, 1)["days"]
        self.assertEqual([day["date"] for day in days], ["2027-01-04"])
        self.assertEqual(days[0]["lessons"][0]["subject"], "CRE")

    def test_no_lessons_from_a_year_without_a_class(self):
        self.lesson(1, 0, term=(2027, "TERM_1"))
        self.enrollments[2027].delete()
        self.assertEqual(self.days(2027, 1, 1), [])

    def test_latest_results(self):
        self.exam("Final", (2026, "TERM_2"), {self.math: 20, self.cre: 30})
        self.exam("Mid-term", (2026, "TERM_3"), {self.math: 40, self.cre: 25})
        self.exam("Final", (2026, "TERM_3"), {self.math: 50}, released=False)
        mate = Enrollment.objects.create(
            student=self.mate, school_class=self.grade5,
            academic_year=self.enrollments[2026].academic_year,
        )
        self.exam("Other", (2026, "TERM_3"), {self.math: 10}, enrollment=mate)

        results = self.get(2026, 10, 5)["results"]
        self.assertEqual(results["title"], "Mid-term")
        self.assertEqual(results["term_label"], "Term 3 2026")
        self.assertEqual(results["mean"], 65.0)
        self.assertEqual(results["level"], grade_for_percentage("Grade 5", 65)[0])
        self.assertEqual((results["best"]["name"], results["best"]["percentage"]),
                         ("Mathematics", 80.0))
        self.assertEqual((results["lowest"]["name"], results["lowest"]["percentage"]),
                         ("CRE", 50.0))
        self.assertEqual([exam["mean"] for exam in results["exams"]], [50.0, 65.0])

    def test_one_subject_has_no_lowest(self):
        self.exam("Final", (2026, "TERM_2"), {self.math: 20})
        self.assertIsNone(self.get(2026, 10, 5)["results"]["lowest"])

    def test_attendance_of_this_term_only(self):
        for day, status in [
            (date(2026, 7, 1), "ABSENT"),
            (date(2026, 10, 1), "PRESENT"),
            (date(2026, 10, 2), "LATE"),
            (date(2026, 10, 5), "ABSENT"),
            (date(2026, 10, 6), "EXCUSED"),
        ]:
            Attendance.objects.create(
                enrollment=self.enrollments[2026], date=day, status=status
            )
        expected = {"term": "Term 3", "is_over": False, "rate": 50.0,
                    "absent": 1, "late": 1, "excused": 1}
        self.assertEqual(self.get(2026, 10, 7)["attendance"], expected)
        # In the holiday it stays, but it isn't "this term" any more
        self.assertEqual(
            self.get(2027, 1, 1)["attendance"], {**expected, "is_over": True}
        )
        self.assertIsNone(self.get(2027, 1, 4)["attendance"])

    def test_attendance_by_term(self):
        url = "/api/student/attendance/"
        self.assertEqual(self.client.get(url).data["terms"], [])
        for number, day, status in [
            (2026, date(2026, 7, 1), "ABSENT"),
            (2026, date(2026, 8, 12), "ABSENT"),  # between two terms
            (2026, date(2026, 10, 1), "PRESENT"),
            (2026, date(2026, 10, 2), "LATE"),
            (2026, date(2026, 10, 5), "ABSENT"),
            (2026, date(2026, 10, 6), "EXCUSED"),
            (2027, date(2027, 1, 5), "PRESENT"),
        ]:
            Attendance.objects.create(
                enrollment=self.enrollments[number], date=day, status=status,
                reason="Sick" if status == "EXCUSED" else "",
            )
        mate = Enrollment.objects.create(
            student=self.mate, academic_year=self.enrollments[2026].academic_year,
            school_class=self.grade5,
        )
        Attendance.objects.create(enrollment=mate, date=date(2026, 10, 7), status="ABSENT")

        with patch("django.utils.timezone.localdate", return_value=date(2027, 1, 8)):
            terms = self.client.get(url).data["terms"]
        self.assertEqual(
            [(t["name"], t["year"], t["school_class"], t["rate"], len(t["days"])) for t in terms],
            [
                ("Term 1", 2027, "Grade 6", 100.0, 1),
                ("Term 3", 2026, "Grade 5", 50.0, 4),
                ("Term 2", 2026, "Grade 5", 0.0, 1),
            ],
        )
        self.assertEqual(
            terms[1]["counts"], {"PRESENT": 1, "ABSENT": 1, "LATE": 1, "EXCUSED": 1}
        )
        self.assertEqual(
            terms[1]["days"][-1],
            {"date": date(2026, 10, 6), "status": "EXCUSED", "reason": "Sick"},
        )

    def test_report_cards_are_the_released_exams_they_sat(self):
        url = "/api/student/report-cards/"
        self.assertEqual(self.client.get(url).data, [])
        term = (2026, "TERM_3")
        self.exam("Old", (2026, "TERM_2"), {self.math: 20})
        self.exam("New", term, {self.math: 35, self.cre: 25})
        self.exam("Secret", term, {self.math: 45}, released=False)
        cards = self.client.get(url).data
        self.assertEqual([(c["title"], c["mean"]) for c in cards], [("New", 60.0), ("Old", 40.0)])
        self.assertEqual(len({c["id"] for c in cards}), 2)

    def test_only_students_have_these_pages(self):
        self.client.force_authenticate(self.teacher)
        for page in ("attendance", "report-cards"):
            with self.subTest(page=page):
                self.assertEqual(self.client.get(f"/api/student/{page}/").status_code, 403)


class SubjectsTests(TestCase):
    """The Subjects page: classes and teachers of a subject, in step with the timetable."""

    def setUp(self):
        self.admin = User.objects.create_user("boss", password="pw", role="ADMIN")
        self.paul, self.ruth = (
            User.objects.create_user(name.lower(), password="pw", role="TEACHER", first_name=name)
            for name in ["Paul", "Ruth"]
        )
        today = timezone.localdate()
        year = AcademicYear.objects.create(
            year=today.year, start_date=today - timedelta(200), end_date=today + timedelta(200)
        )
        self.past, self.now, self.later = (
            Term.objects.create(
                academic_year=year,
                name=f"TERM_{number}",
                start_date=today + timedelta(start),
                end_date=today + timedelta(start + 60),
            )
            for number, start in [(1, -150), (2, -10), (3, 90)]
        )
        self.first = Period.objects.create(
            name="Period 1", start_time=time(8), end_time=time(8, 35)
        )
        self.second = Period.objects.create(
            name="Period 2", start_time=time(8, 35), end_time=time(9, 10)
        )
        self.five, self.six = (SchoolClass.objects.create(name=f"Grade {n}") for n in [5, 6])
        self.maths = Subject.objects.create(name="Mathematics", code="MATH101")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def lesson(self, school_class, teacher, day=1, term=None, period=None, **fields):
        return Lesson.objects.create(
            term=term or self.now,
            school_class=school_class,
            teacher=teacher,
            day=day,
            period=period or self.first,
            subject=fields.pop("subject", self.maths),
            **fields,
        )

    def url(self, rest=""):
        return f"/api/subjects/{self.maths.pk}/{rest}"

    def rows(self):
        return {row["name"]: row for row in self.client.get(self.url()).data["classes"]}

    def give(self, school_class, teacher):
        return self.client.post(
            self.url("teacher/"),
            {"school_class": school_class.pk, "teacher": teacher and teacher.pk},
            format="json",
        )

    def save(self, name, classes, subject=None):
        send = self.client.patch if subject else self.client.post
        return send(
            f"/api/subjects/{subject.pk}/" if subject else "/api/subjects/",
            {"name": name, "classes": [one.pk for one in classes]},
            format="json",
        )

    def test_only_for_the_admin(self):
        for user in [self.paul, User.objects.create_user("kid", password="pw", role="STUDENT")]:
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get("/api/subjects/").status_code, 403)
            self.assertEqual(self.save("Music", [self.five]).status_code, 403)
            self.assertEqual(self.give(self.five, self.paul).status_code, 403)
            self.assertEqual(self.client.delete(self.url()).status_code, 403)

    def test_adds_and_edits_a_subject(self):
        added = self.save(" Music ", [self.five, self.six])
        self.assertEqual(added.status_code, 201)
        self.assertEqual(added.data["name"], "Music")
        self.assertEqual([row["teacher"] for row in added.data["classes"]], [None, None])
        music = Subject.objects.get(name="Music")
        music.taught_in.filter(school_class=self.five).update(teacher=self.paul)
        edited = self.save("Music and dance", [self.five], music)
        self.assertEqual(edited.status_code, 200)
        self.assertEqual([row["teacher_name"] for row in edited.data["classes"]], ["Paul"])

    def new_exam(self, term, school_class):
        return self.client.post(
            "/api/examinations/",
            {"title": "Half-term", "term": term.pk, "school_classes": [school_class.pk]},
            format="json",
        )

    def papers(self):
        return dict(ExaminationSubject.objects.values_list("subject__name", "teacher__first_name"))

    def test_an_exam_needs_teachers_but_no_timetable(self):
        refused = self.new_exam(self.later, self.five)
        self.assertEqual(
            refused.data["detail"],
            "Choose who teaches in Grade 5 on the Subjects page first.",
        )
        self.maths.taught_in.create(school_class=self.five, teacher=self.ruth)
        music = Subject.objects.create(name="Music")
        music.taught_in.create(school_class=self.five)  # nobody teaches it yet
        self.assertEqual(self.new_exam(self.later, self.five).status_code, 201)
        self.assertEqual(self.papers(), {"Mathematics": "Ruth"})

    def test_an_exam_goes_to_the_teacher_on_the_subjects_page(self):
        self.lesson(self.five, self.paul)
        self.lesson(self.five, self.ruth, day=2)
        self.maths.taught_in.update(teacher=None)
        refused = self.new_exam(self.now, self.five)
        self.assertIn("Choose one on the Subjects page", refused.data["detail"])
        self.maths.taught_in.update(teacher=self.ruth)
        self.assertEqual(self.new_exam(self.now, self.five).status_code, 201)
        self.assertEqual(self.papers(), {"Mathematics": "Ruth"})

    def test_an_exam_of_a_past_term_follows_its_own_timetable(self):
        self.maths.taught_in.create(school_class=self.five, teacher=self.ruth)
        refused = self.new_exam(self.past, self.five)
        self.assertEqual(refused.data["detail"], "Grade 5 has no timetable for that term.")
        self.lesson(self.five, self.paul, term=self.past)
        self.assertEqual(self.new_exam(self.past, self.five).status_code, 201)
        self.assertEqual(self.papers(), {"Mathematics": "Paul"})

    def test_editing_keeps_the_code(self):
        self.assertEqual(self.save("Maths", [self.five], self.maths).status_code, 200)
        self.maths.refresh_from_db()
        self.assertEqual((self.maths.name, self.maths.code), ("Maths", "MATH101"))

    def test_refuses_a_wrong_subject(self):
        self.assertEqual(
            self.save("mathematics", [self.five]).data["name"], ["You already have this subject"]
        )
        self.assertEqual(self.save("Music", []).status_code, 400)
        self.assertEqual(self.save(" ", [self.five]).status_code, 400)
        self.assertEqual(Subject.objects.count(), 1)

    def test_follows_the_timetable(self):
        self.lesson(self.five, self.paul, is_double=True)
        self.lesson(self.five, self.paul, day=2)
        row = self.rows()["Grade 5"]
        self.assertEqual((row["teacher_name"], row["lessons"], row["also"]), ("Paul", 3, []))
        # One of the lessons goes to someone else: still Paul's class
        other = Lesson.objects.get(day=2)
        other.teacher = self.ruth
        other.save()
        row = self.rows()["Grade 5"]
        self.assertEqual((row["teacher_name"], row["also"]), ("Paul", ["Ruth"]))
        # And now all of them
        double = Lesson.objects.get(day=1)
        double.teacher = self.ruth
        double.save()
        self.assertEqual(self.rows()["Grade 5"]["teacher_name"], "Ruth")

    def test_a_past_term_changes_nothing(self):
        self.lesson(self.five, self.paul, term=self.past)
        self.assertEqual(self.rows(), {})

    def test_importing_a_timetable_fills_it(self):
        self.lesson(self.five, self.paul, term=self.past)
        self.client.post(
            "/api/lessons/copy/", {"from": self.past.pk, "to": self.later.pk}, format="json"
        )
        self.assertEqual(self.rows()["Grade 5"]["teacher_name"], "Paul")

    def test_a_new_teacher_gets_the_lessons_from_now_on(self):
        old = self.lesson(self.five, self.paul, term=self.past)
        for term in [self.now, self.later]:
            self.lesson(self.five, self.paul, term=term)
        others = self.lesson(self.six, self.paul, day=2)
        self.assertEqual(self.give(self.five, self.ruth).status_code, 200)
        self.assertEqual(
            {lesson.teacher for lesson in self.five.lessons.exclude(pk=old.pk)}, {self.ruth}
        )
        for lesson in [old, others]:
            lesson.refresh_from_db()
            self.assertEqual(lesson.teacher, self.paul)

    def test_nobody_is_in_two_classes_at_once(self):
        self.lesson(self.five, self.paul, period=self.second)
        self.lesson(self.six, self.ruth, is_double=True)
        refused = self.give(self.five, self.ruth)
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(refused.data["detail"], "Ruth teaches Grade 6 on Monday, Period 2")
        self.assertEqual(self.rows()["Grade 5"]["teacher_name"], "Paul")
        self.assertEqual(self.give(self.six, self.paul).status_code, 400)

    def test_no_teacher_only_without_lessons(self):
        self.save("Mathematics", [self.five, self.six], self.maths)
        self.lesson(self.five, self.paul)
        self.assertEqual(self.give(self.five, None).status_code, 400)
        self.assertEqual(self.give(self.six, self.ruth).status_code, 200)
        self.assertEqual(self.give(self.six, None).status_code, 200)
        self.assertIsNone(self.rows()["Grade 6"]["teacher"])

    def test_refuses_an_unknown_class_or_teacher(self):
        self.assertEqual(self.give(self.five, self.paul).status_code, 404)
        self.save("Mathematics", [self.five], self.maths)
        self.assertEqual(self.give(self.five, self.admin).status_code, 404)
        for body in [{}, {"school_class": "x"}, {"school_class": self.five.pk, "teacher": "x"}]:
            answer = self.client.post(self.url("teacher/"), body, format="json")
            self.assertIn(answer.status_code, [400, 404])

    def test_a_class_with_lessons_stays(self):
        self.lesson(self.five, self.paul)
        refused = self.save("Sums", [self.six], self.maths)
        self.assertEqual(refused.data["detail"], "Grade 5 has lessons in the timetable")
        self.maths.refresh_from_db()
        self.assertEqual(self.maths.name, "Mathematics")
        self.assertEqual(list(self.rows()), ["Grade 5"])

    def test_deletes_only_what_is_not_used(self):
        music = Subject.objects.create(name="Music")
        self.save("Music", [self.five], music)
        self.assertEqual(self.client.delete(f"/api/subjects/{music.pk}/").status_code, 204)
        self.lesson(self.five, self.paul, term=self.past)
        refused = self.client.delete(self.url())
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(refused.data["detail"], "It has lessons in the timetable")

    def test_someone_who_left_is_not_the_teacher(self):
        self.save("Mathematics", [self.five], self.maths)
        self.give(self.five, self.paul)
        self.paul.is_active = False
        self.paul.save()
        self.assertIsNone(self.rows()["Grade 5"]["teacher"])

    def test_the_number_of_queries_does_not_grow(self):
        self.lesson(self.five, self.paul)
        with self.assertNumQueries(7):
            self.client.get("/api/subjects/")
        for number in range(6):
            self.save(f"Subject {number}", [self.five, self.six])
        with self.assertNumQueries(7):
            self.client.get("/api/subjects/")


class SubjectTeacherTests(TestCase):
    """Someone who teaches without being a class teacher, and someone who just joined."""

    def setUp(self):
        self.head, self.paul, self.new = (
            User.objects.create_user(name.lower(), password="pw", role="TEACHER", first_name=name)
            for name in ["Head", "Paul", "New"]
        )
        today = timezone.localdate()
        self.year = AcademicYear.objects.create(
            year=today.year, start_date=today - timedelta(50), end_date=today + timedelta(200)
        )
        self.term = Term.objects.create(
            academic_year=self.year,
            name="TERM_1",
            start_date=today - timedelta(10),
            end_date=today + timedelta(60),
        )
        self.five, self.six = (
            SchoolClass.objects.create(name=f"Grade {n}", class_teacher=self.head) for n in [5, 6]
        )
        student = User.objects.create_user("kid", password="pw", role="STUDENT")
        Enrollment.objects.create(
            student=student, school_class=self.five, academic_year=self.year
        )
        self.maths = Subject.objects.create(name="Mathematics", code="MATH")
        self.art = Subject.objects.create(name="Art", code="ART")
        period = Period.objects.create(name="One", start_time=time(8), end_time=time(8, 35))
        for day, double in [(1, False), (2, True)]:
            Lesson.objects.create(
                term=self.term,
                school_class=self.five,
                teacher=self.paul,
                subject=self.maths,
                day=day,
                period=period,
                is_double=double,
            )
        # Given to Paul on the Subjects page, without lessons yet
        SubjectClass.objects.create(school_class=self.six, subject=self.art, teacher=self.paul)
        self.client = APIClient()

    def get(self, user, path):
        self.client.force_authenticate(user)
        response = self.client.get(f"/api/{path}/")
        self.assertEqual(response.status_code, 200)
        return response.data

    def exam(self, teacher, **fields):
        exam = Examination.objects.create(
            title=f"Exam {Examination.objects.count() + 1}",
            term=self.term,
            school_class=self.five,
            created_by=self.head,
            **fields,
        )
        return ExaminationSubject.objects.create(
            examination=exam, subject=self.maths, teacher=teacher
        )

    def test_dashboard_lists_the_classes_they_teach(self):
        data = self.get(self.paul, "teacher/dashboard")
        self.assertIsNone(data["school_class"])
        self.assertEqual(
            [
                (row["class_name"], row["subject_name"], row["students"], row["lessons"])
                for row in data["teaches"]
            ],
            [("Grade 5", "Mathematics", 1, 3), ("Grade 6", "Art", 0, 0)],
        )

    def test_dashboard_lists_only_their_own_marks_still_to_enter(self):
        waiting = self.exam(self.paul)
        self.exam(self.head)
        self.exam(self.paul, released_at=timezone.now())
        sent = self.exam(self.paul)
        sent.submitted_at = timezone.now()
        sent.save()
        marks = self.get(self.paul, "teacher/dashboard")["marks_to_enter"]
        self.assertEqual([row["id"] for row in marks], [waiting.pk])

    def test_a_new_teacher_has_nothing_yet(self):
        data = self.get(self.new, "teacher/dashboard")
        self.assertEqual((data["teaches"], data["marks_to_enter"]), ([], []))

    def test_profile_tells_class_teachers_from_the_others(self):
        self.assertEqual(
            self.get(self.head, "profile/me")["class_teacher_of"], ["Grade 5", "Grade 6"]
        )
        profile = self.get(self.paul, "profile/me")
        self.assertEqual(profile["class_teacher_of"], [])
        self.assertEqual(len(profile["teaches"]), 2)
        self.assertEqual(self.get(self.new, "profile/me")["teaches"], [])


class NewTeacherTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("head", password="pw", role="ADMIN")
        self.ian = User.objects.create_user("ian", password="pw", role="TEACHER", first_name="Ian")
        self.ruth = User.objects.create_user("ruth", password="pw", role="TEACHER")
        today = timezone.localdate()
        year = AcademicYear.objects.create(
            year=today.year, start_date=today - timedelta(50), end_date=today + timedelta(200)
        )
        self.term = Term.objects.create(
            academic_year=year,
            name="TERM_1",
            start_date=today - timedelta(10),
            end_date=today + timedelta(60),
        )
        self.period = Period.objects.create(name="One", start_time=time(8), end_time=time(9))
        self.five = SchoolClass.objects.create(name="Grade 5", class_teacher=self.ian)
        self.six = SchoolClass.objects.create(name="Grade 6")
        self.maths = Subject.objects.create(name="Mathematics", code="MATH")
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def add(self, classes=(), **changes):
        # Sent as a form, like the page does
        teaches = [{"subject": self.maths.pk, "school_class": one.pk} for one in classes]
        details = {
            "first_name": "Patience",
            "last_name": "Wangari",
            "gender": "FEMALE",
            "phone_number": "0712 345 678",
            "email": "p@example.com",
            "teaches": json.dumps(teaches),
            **changes,
        }
        return self.client.post("/api/teachers/", details, format="multipart")

    def lesson(self, school_class, teacher):
        return Lesson.objects.create(
            term=self.term,
            school_class=school_class,
            teacher=teacher,
            subject=self.maths,
            day=1,
            period=self.period,
        )

    def test_a_new_teacher_can_log_in_and_needs_no_class(self):
        response = self.add(date_of_birth="")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["username"], "patience.wangari")
        self.assertEqual(response.data["class_teacher_of"], [])
        teacher = User.objects.get(pk=response.data["id"])
        self.assertEqual((teacher.role, teacher.email), ("TEACHER", "p@example.com"))
        login = {key: response.data[key] for key in ("username", "password")}
        self.assertEqual(APIClient().post("/api/token/", login).status_code, 200)

    def test_gets_classes_without_a_teacher(self):
        # Grade 6 doesn't take the subject yet
        response = self.add([self.six], class_teacher_of=self.six.pk)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["class_teacher_of"], ["Grade 6"])
        teacher = User.objects.get(pk=response.data["id"])
        self.assertEqual(teacher.subjects_taught.get().school_class, self.six)

    def test_takes_over_from_someone_who_left(self):
        lesson = self.lesson(self.five, self.ian)
        self.ian.is_active = False
        self.ian.save()
        response = self.add([self.five], class_teacher_of=self.five.pk)
        self.assertEqual(response.status_code, 201, response.data)
        lesson.refresh_from_db()
        self.assertEqual(lesson.teacher_id, response.data["id"])

    def test_nobody_is_replaced(self):
        self.lesson(self.five, self.ian)
        for details, reason in (
            ({"classes": [self.six, self.five]}, "Ian teaches Mathematics in Grade 5"),
            ({"class_teacher_of": self.five.pk}, "Ian is the class teacher of Grade 5"),
        ):
            with self.subTest(reason=reason):
                response = self.add(**details)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.data["detail"], reason)
        self.assertEqual(User.objects.filter(role="TEACHER").count(), 2)
        self.assertEqual(SubjectClass.objects.count(), 1)

    def test_two_lessons_at_the_same_time_add_nothing(self):
        self.lesson(self.five, self.ian)
        self.lesson(self.six, self.ruth)
        User.objects.filter(role="TEACHER").update(is_active=False)
        response = self.add([self.five, self.six])
        self.assertEqual(response.status_code, 400)
        self.assertIn("Monday, One", response.data["detail"])
        self.assertEqual(User.objects.filter(role="TEACHER").count(), 2)

    def test_wrong_details_are_refused_and_nothing_is_saved(self):
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        for field, value in {
            "first_name": "  ",
            "gender": "OTHER",
            "email": "not an email",
            "phone_number": "call me",
            "date_of_birth": tomorrow,
            "photo": SimpleUploadedFile("photo.jpg", b"not a photo"),
            "class_teacher_of": 9999,
            "teaches": json.dumps([{"subject": self.maths.pk, "school_class": 9999}]),
        }.items():
            with self.subTest(field=field):
                response = self.add(**{field: value})
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.data)
        for teaches in ("not json", "5", "[5]", '{"subject": 1}', '[{"subject": "x"}]'):
            with self.subTest(teaches=teaches):
                self.assertEqual(self.add(teaches=teaches).status_code, 400)
        self.assertEqual(User.objects.filter(role="TEACHER").count(), 2)

    def test_role_cannot_be_sent_in_and_only_admins_can_add(self):
        teacher = User.objects.get(pk=self.add(role="ADMIN", is_superuser="true").data["id"])
        self.assertEqual((teacher.role, teacher.is_superuser), ("TEACHER", False))
        self.client.force_authenticate(teacher)
        self.assertEqual(self.add().status_code, 403)


class AdminSiteTests(TestCase):
    """The pages must not ask the database once for every name on them."""

    def setUp(self):
        self.client.force_login(
            User.objects.create_superuser("root", password="pw", role="ADMIN")
        )
        self.add(1)

    def add(self, number):
        year = AcademicYear.objects.create(
            year=2026 + number,
            start_date=date(2026 + number, 1, 1),
            end_date=date(2026 + number, 12, 31),
        )
        term = Term.objects.create(
            name="TERM_1", academic_year=year, start_date=year.start_date,
            end_date=date(2026 + number, 4, 1),
        )
        teacher = User.objects.create_user(f"teacher{number}", role="TEACHER")
        student = User.objects.create_user(f"student{number}", role="STUDENT")
        school_class = SchoolClass.objects.create(name=f"Grade {number}")
        subject = Subject.objects.create(name=f"Subject {number}", code=f"S{number}")
        enrollment = Enrollment.objects.create(
            student=student, school_class=school_class, academic_year=year
        )
        Attendance.objects.create(
            enrollment=enrollment, date=date(2026 + number, 1, 5), status="PRESENT",
            recorded_by=teacher,
        )
        exam = Examination.objects.create(
            title="Exam", school_class=school_class, term=term, created_by=teacher
        )
        paper = ExaminationSubject.objects.create(
            examination=exam, subject=subject, teacher=teacher
        )
        self.mark = ExaminationMark.objects.create(
            examination_subject=paper, enrollment=enrollment, score=50
        )

    def queries(self, path):
        with CaptureQueriesContext(connection) as queries:
            self.assertEqual(self.client.get(path).status_code, 200)
        return len(queries)

    def test_more_records_need_no_more_queries(self):
        lists = ["enrollment", "attendance", "examination", "examinationmark", "lesson", "term"]
        paths = [f"/admin/academics/{name}/" for name in lists]
        paths += ["/admin/academics/examinationmark/add/", "/admin/academics/attendance/add/"]
        for path in paths:
            self.queries(path)  # Django remembers a few things after the first time
        before = {path: self.queries(path) for path in paths}
        for number in range(2, 7):
            self.add(number)
        self.assertEqual({path: self.queries(path) for path in paths}, before)


class TranscriptTests(TestCase):
    def setUp(self):
        self.boss = self.person("boss", "ADMIN")
        self.teacher = self.person("teach", "TEACHER")
        self.ann = self.person("ann", "STUDENT")
        self.ben = self.person("ben", "STUDENT")
        self.math = Subject.objects.create(name="Mathematics", code="M")
        self.art = Subject.objects.create(name="Art", code="A")
        self.exam(2025, "Grade 4", "Opener", {self.math: 90, self.art: 60})
        self.exam(2026, "Grade 5", "Opener", {self.math: 50})
        self.exam(2026, "Grade 5", "Final", {self.math: 70, self.art: None})
        self.exam(2026, "Grade 5", "Secret", {self.math: 10}, is_released=False)

    def person(self, username, role):
        return User.objects.create_user(username, password="pw", role=role)

    def exam(self, year, class_name, title, scores, is_released=True):
        """A score of None means that Ann was absent."""
        year, _ = AcademicYear.objects.get_or_create(
            year=year, defaults={"start_date": date(year, 1, 1), "end_date": date(year, 12, 31)}
        )
        term, _ = Term.objects.get_or_create(
            academic_year=year, name="TERM_1",
            defaults={"start_date": year.start_date, "end_date": date(year.year, 4, 1)},
        )
        school_class, _ = SchoolClass.objects.get_or_create(name=class_name)
        exam = Examination.objects.create(
            title=title, term=term, school_class=school_class, created_by=self.boss,
            released_at=timezone.now() if is_released else None,
        )
        ann, ben = [
            Enrollment.objects.get_or_create(
                student=student, academic_year=year, defaults={"school_class": school_class}
            )[0]
            for student in [self.ann, self.ben]
        ]
        for subject, score in scores.items():
            paper = ExaminationSubject.objects.create(
                examination=exam, subject=subject, teacher=self.teacher
            )
            ExaminationMark.objects.create(examination_subject=paper, enrollment=ben, score=1)
            if score is None:
                ExaminationAbsence.objects.create(examination_subject=paper, enrollment=ann)
            else:
                ExaminationMark.objects.create(
                    examination_subject=paper, enrollment=ann, score=score
                )

    def ask(self, user, method="get", student=None, release=False):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        path = f"/api/students/{(student or self.ann).pk}/transcript/"
        return getattr(client, method)(path + ("release/" if release else ""))

    def test_has_every_released_exam_of_all_years(self):
        terms = self.ask(self.boss).data["terms"]
        self.assertEqual(
            [(t["year"], t["class_name"], t["name"], t["exams"]) for t in terms],
            [
                (2025, "Grade 4", "Term 1", ["Opener"]),
                (2026, "Grade 5", "Term 1", ["Opener", "Final"]),
            ],
        )
        art, math = terms[1]["subjects"]
        self.assertEqual((art["name"], art["results"]), ("Art", [None, "absent"]))
        self.assertEqual([r["percentage"] for r in math["results"]], [50, 70])
        self.assertEqual(terms[0]["means"][0]["percentage"], 75)
        self.assertEqual(terms[1]["means"][1]["percentage"], 70)  # not counting Art

    def test_a_student_only_gets_their_own_and_only_when_allowed(self):
        self.assertEqual(self.ask(self.ann).status_code, 403)
        allowed = self.ask(self.boss, "put", release=True)
        self.assertEqual(allowed.data["allowed_by"], "boss")
        self.assertEqual(self.ask(self.ann).status_code, 200)
        self.assertEqual(self.ask(self.ann, student=self.ben).status_code, 403)
        self.assertEqual(self.ask(self.ben, student=self.ann).status_code, 403)
        self.assertEqual(self.ask(self.ben).status_code, 403)

        profile = APIClient()
        profile.force_authenticate(self.ann)
        self.assertTrue(profile.get("/api/profile/me/").data["transcript"])
        # Once more keeps who allowed it first
        again = self.ask(self.boss, "put", release=True)
        self.assertEqual(again.data["allowed_at"], allowed.data["allowed_at"])
        self.assertEqual(self.ask(self.boss, "delete", release=True).status_code, 204)
        self.assertEqual(self.ask(self.ann).status_code, 403)
        self.assertIsNone(profile.get("/api/profile/me/").data["transcript"])

    def test_only_the_office_can_allow_it(self):
        for method in ["put", "delete"]:
            self.assertEqual(self.ask(None, method, release=True).status_code, 401)
            for user in [self.ann, self.teacher]:
                self.assertEqual(self.ask(user, method, release=True).status_code, 403)
        self.assertEqual(self.ask(None).status_code, 401)
        self.assertEqual(self.ask(self.teacher).status_code, 403)
        self.assertEqual(self.ask(self.boss, student=self.teacher).status_code, 404)
        self.assertEqual(
            self.ask(self.boss, "put", student=self.teacher, release=True).status_code, 404
        )
