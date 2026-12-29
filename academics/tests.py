from datetime import date, time

from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Guardian, User
from .examination_views import grade_for_percentage
from .models import (
    AcademicYear,
    Attendance,
    Enrollment,
    Examination,
    ExaminationMark,
    ExaminationSubject,
    Lesson,
    Period,
    SchoolClass,
    Subject,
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
        self.assertTrue(
            students_by_id[self.student_one.id]["photo"].endswith(
                self.student_one.photo.url
            )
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
        self.assertTrue(students[one.id]["photo"].endswith("photos/student-one.jpg"))
        self.assertIsNone(students[two.id]["photo"])
        self.assertEqual(students[one.id]["total"], 160.0)
        self.assertEqual(students[one.id]["mean"], 80.0)
        self.assertEqual(students[one.id]["deviation"], 10.0)
        self.assertEqual(students[two.id]["marks"], {self.math.id: 50.0})
        self.assertIsNone(students[two.id]["deviation"])
        self.assertEqual(data["subjects"][0]["previous_average_percentage"], 60.0)

        # Another subject teacher sees only their own.
        data, students = students_seen_by(self.science_teacher, second)
        self.assertEqual([row["name"] for row in data["subjects"]], ["Science"])
        self.assertEqual(students[one.id]["marks"], {self.science.id: 90.0})
        self.assertEqual(students[one.id]["total"], 90.0)
        self.assertEqual(students[one.id]["deviation"], 10.0)
        self.assertIsNone(students[two.id]["total"])

        # Nothing to compare the first exam with.
        _, students = students_seen_by(self.math_teacher, first)
        self.assertIsNone(students[one.id]["deviation"])

        # One student's year: released exams up to the chosen one, oldest first.
        def year_seen_by(user, exam, student):
            self.client.force_authenticate(user)
            return self.client.get(
                "/api/examination-analytics/", {"examination": exam.id, "student": student}
            )

        exams = year_seen_by(self.math_teacher, second, one.id).data["exams"]
        self.assertEqual([exam["title"] for exam in exams], ["First", "Second"])
        self.assertEqual([exam["mean"] for exam in exams], [70.0, 80.0])
        self.assertEqual([exam["total"] for exam in exams], [140.0, 160.0])
        exams = year_seen_by(self.math_teacher, first, one.id).data["exams"]
        self.assertEqual([exam["title"] for exam in exams], ["First"])

        # A paper the student missed is still listed as set.
        exams = year_seen_by(self.math_teacher, second, two.id).data["exams"]
        self.assertEqual(len(exams), 1)
        self.assertEqual(exams[0]["marks"], {self.math.id: 50.0})
        self.assertEqual(set(exams[0]["subjects"]), {self.math.id, self.science.id})

        # The same limits apply to one student as to the class.
        exams = year_seen_by(self.science_teacher, second, one.id).data["exams"]
        self.assertEqual([exam["marks"] for exam in exams],
                         [{self.science.id: 80.0}, {self.science.id: 90.0}])
        self.assertEqual(year_seen_by(self.math_teacher, second, 999999).status_code, 404)
        self.assertEqual(year_seen_by(self.math_teacher, second, "x").status_code, 400)
        self.assertEqual(year_seen_by(self.student_one, second, one.id).status_code, 403)
