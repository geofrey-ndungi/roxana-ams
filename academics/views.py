from rest_framework import serializers, viewsets
from .models import AcademicYear, Term,  SchoolClass, Subject, Enrollment, Leaver, Attendance, Period, Lesson, NO_SCHOOL, is_school_day
from .serializers import (AcademicYearSerializer,
                          TermSerializer, 
                          EnrollmentSerializer, 
                          SchoolClassSerializer,
                          AttendanceSerializer,
                          PeriodSerializer, LessonSerializer,
                          NewStudentSerializer,
                          EditStudentSerializer,
                          EditTeacherSerializer)
from .examination_views import student_exam_results
from .new_teacher import NewTeacherSerializer, add_teacher
from .permissions import IsAdminOrReadOnly, IsClassTeacherOrAdmin
from .school_year import (
    SchoolYearSerializer,
    current_academic_year,
    current_term,
    delete_year,
    describe_year,
)
from .subject_teachers import SubjectError, classes_of, marks_to_enter
from .timetable_copy import CopyError, copy_lessons, list_sources
from .transcripts import release_of
from django.db.models import Count, Exists, F, OuterRef, Prefetch
from rest_framework.views import APIView
from rest_framework.response import Response
from django.utils import timezone
from django.shortcuts import get_object_or_404
import datetime
from django.db import IntegrityError, transaction
from rest_framework.decorators import action
from accounts.logins import make_password, make_username
from accounts.models import Guardian, User
from accounts.photos import photo_url

from django.core.exceptions import ObjectDoesNotExist
from django.core.exceptions import ValidationError




class AcademicYearViewSet(viewsets.ModelViewSet):
    """Adding, changing and deleting are for the Academic years page."""

    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer
    permission_classes = [IsAdminOrReadOnly]
    http_method_names = ["get", "post", "put", "delete", "head", "options"]

    @action(detail=False)
    def overview(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can see this page."}, status=403
            )
        return Response(
            {
                "today": timezone.localdate(),
                "years": [describe_year(year) for year in self.get_queryset()],
            }
        )

    def _save(self, request, year=None):
        serializer = SchoolYearSerializer(year, data=request.data)
        if not serializer.is_valid():
            problems = serializer.errors.get("non_field_errors")
            return Response(
                {"detail": problems[0] if problems else "Check the year and its dates"},
                status=400,
            )
        try:
            saved = serializer.save()
        except IntegrityError:  # someone else added the same year just now
            return Response({"detail": "That year is already here"}, status=400)
        return Response(describe_year(saved), status=200 if year else 201)

    def create(self, request, *args, **kwargs):
        return self._save(request)

    def update(self, request, *args, **kwargs):
        return self._save(request, self.get_object())

    def destroy(self, request, *args, **kwargs):
        if not delete_year(self.get_object().pk):
            return Response(
                {"detail": "This year has students, lessons or exams in it"}, status=400
            )
        return Response(status=204)


class TermViewSet(viewsets.ReadOnlyModelViewSet):
    """Only to read: the terms are saved together with their year."""

    queryset = Term.objects.all()
    serializer_class = TermSerializer
    permission_classes = [IsAdminOrReadOnly]


def present_rate(counts):
    """(present + late) divided by the students recorded, as a percent."""
    recorded = sum(counts.values())
    attended = counts["PRESENT"] + counts["LATE"]
    return round(attended / recorded * 100, 1) if recorded else None


class SchoolClassViewSet(viewsets.ModelViewSet):
    queryset = SchoolClass.objects.all() # default: returns for all Classes
    serializer_class = SchoolClassSerializer
    permission_classes = [IsAdminOrReadOnly]


    # This runs instead of the plain `queryset` line above, whenever
    # DRF needs to decide what to return for a request. It lets us
    # change the result based on things like the URL's query params.
    def get_queryset(self):
        queryset = SchoolClass.objects.all()
        mine = self.request.query_params.get("mine")

        if mine == "true":
            queryset = queryset.filter(class_teacher=self.request.user)

        return queryset

    @action(detail=True, methods=["get"], url_path="profile")
    def profile(self, request, pk=None):
        """Extra numbers for the class profile page (administrators only)."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view class profiles."},
                status=403,
            )

        school_class = self.get_object()
        today = timezone.localdate()
        year = current_academic_year(today)
        term = current_term(today)

        enrollments = (
            Enrollment.objects.filter(school_class=school_class, academic_year=year)
            if year
            else Enrollment.objects.none()
        )

        # Attendance for the last 7 days that have records, oldest first
        recent_dates = list(
            Attendance.objects.filter(enrollment__in=enrollments, date__lte=today)
            .order_by("-date")
            .values_list("date", flat=True)
            .distinct()[:7]
        )
        per_day = {d: empty_counts() for d in recent_dates}
        day_rows = (
            Attendance.objects.filter(enrollment__in=enrollments, date__in=recent_dates)
            .values("date", "status")
            .annotate(total=Count("id"))
        )
        for row in day_rows:
            per_day[row["date"]][row["status"]] = row["total"]

        attendance_week = [
            {"date": day, "rate": present_rate(per_day[day])}
            for day in sorted(recent_dates)
        ]

        # Each student's attendance this term, and today's status
        term_counts = {}
        if term:
            term_rows = (
                Attendance.objects.filter(
                    enrollment__in=enrollments,
                    date__gte=term.start_date,
                    date__lte=today,
                )
                .values("enrollment_id", "status")
                .annotate(total=Count("id"))
            )
            for row in term_rows:
                term_counts.setdefault(row["enrollment_id"], empty_counts())[
                    row["status"]
                ] = row["total"]

        today_status = dict(
            Attendance.objects.filter(enrollment__in=enrollments, date=today)
            .values_list("enrollment_id", "status")
        )
        status_labels = dict(Attendance.Status.choices)

        student_stats = [
            {
                "id": student_id,
                "attendance_rate": (
                    present_rate(term_counts[enrollment_id])
                    if enrollment_id in term_counts
                    else None
                ),
                "today_status": status_labels.get(today_status.get(enrollment_id)),
            }
            for enrollment_id, student_id in enrollments.values_list("id", "student_id")
        ]

        # Subjects taught to this class this term, with their teachers
        subjects = []
        if term:
            lessons = (
                Lesson.objects.filter(school_class=school_class, term=term)
                .select_related("subject", "teacher")
                .order_by("subject__name")
            )
            teachers_by_subject = {}
            for lesson in lessons:
                teacher_name = lesson.teacher.get_full_name() or lesson.teacher.username
                names = teachers_by_subject.setdefault(lesson.subject.name, [])
                if teacher_name not in names:
                    names.append(teacher_name)
            subjects = [
                {"name": name, "teacher": ", ".join(names)}
                for name, names in teachers_by_subject.items()
            ]

        return Response(
            {
                "attendance_week": attendance_week,
                "student_stats": student_stats,
                "subjects": subjects,
            }
        )

    @action(detail=True, methods=["get"], url_path="profile")
    def profile(self, request, pk=None):
        """Extra numbers for the class profile page (administrators only)."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view class profiles."},
                status=403,
            )

        school_class = self.get_object()
        today = timezone.localdate()
        year = current_academic_year(today)
        term = current_term(today)

        enrollments = (
            Enrollment.objects.filter(school_class=school_class, academic_year=year)
            if year
            else Enrollment.objects.none()
        )

        # Attendance for the last 7 days that have records, oldest first
        recent_dates = list(
            Attendance.objects.filter(enrollment__in=enrollments, date__lte=today)
            .order_by("-date")
            .values_list("date", flat=True)
            .distinct()[:7]
        )
        per_day = {d: empty_counts() for d in recent_dates}
        day_rows = (
            Attendance.objects.filter(enrollment__in=enrollments, date__in=recent_dates)
            .values("date", "status")
            .annotate(total=Count("id"))
        )
        for row in day_rows:
            per_day[row["date"]][row["status"]] = row["total"]

        attendance_week = [
            {"date": day, "rate": present_rate(per_day[day])}
            for day in sorted(recent_dates)
        ]

        # Each student's attendance this term, and today's status
        term_counts = {}
        if term:
            term_rows = (
                Attendance.objects.filter(
                    enrollment__in=enrollments,
                    date__gte=term.start_date,
                    date__lte=today,
                )
                .values("enrollment_id", "status")
                .annotate(total=Count("id"))
            )
            for row in term_rows:
                term_counts.setdefault(row["enrollment_id"], empty_counts())[
                    row["status"]
                ] = row["total"]

        today_status = dict(
            Attendance.objects.filter(enrollment__in=enrollments, date=today)
            .values_list("enrollment_id", "status")
        )
        status_labels = dict(Attendance.Status.choices)

        student_stats = [
            {
                "id": student_id,
                "attendance_rate": (
                    present_rate(term_counts[enrollment_id])
                    if enrollment_id in term_counts
                    else None
                ),
                "today_status": status_labels.get(today_status.get(enrollment_id)),
            }
            for enrollment_id, student_id in enrollments.values_list("id", "student_id")
        ]

        # Subjects taught to this class this term, with their teachers
        subjects = []
        if term:
            lessons = (
                Lesson.objects.filter(school_class=school_class, term=term)
                .select_related("subject", "teacher")
                .order_by("subject__name")
            )
            teachers_by_subject = {}
            for lesson in lessons:
                teacher_name = lesson.teacher.get_full_name() or lesson.teacher.username
                names = teachers_by_subject.setdefault(lesson.subject.name, [])
                if teacher_name not in names:
                    names.append(teacher_name)
            subjects = [
                {"name": name, "teacher": ", ".join(names)}
                for name, names in teachers_by_subject.items()
            ]

        return Response(
            {
                "attendance_week": attendance_week,
                "student_stats": student_stats,
                "subjects": subjects,
            }
        )
        
    
        queryset = SchoolClass.objects.all()
        mine = self.request.query_params.get("mine")

        if mine == "true":
            queryset = queryset.filter(class_teacher=self.request.user)

        return queryset


class EnrollmentViewSet(viewsets.ModelViewSet):
    queryset = Enrollment.objects.all()
    serializer_class = EnrollmentSerializer
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        user = self.request.user
        queryset = Enrollment.objects.select_related("student", "school_class")

        # Who is allowed to see which enrollments
        if user.role == "TEACHER":
            queryset = queryset.filter(school_class__class_teacher=user)
        elif user.role == "STUDENT":
            queryset = queryset.filter(student=user)
        elif user.role != "ADMIN":
            queryset = queryset.none()  # any other role sees nothing

        # Optional filters: /api/enrollments/?school_class=1&academic_year=2
        # ?date=2026-10-16 gives the students of the school year on that day
        school_class = self.request.query_params.get("school_class")
        academic_year = self.request.query_params.get("academic_year")
        raw_date = self.request.query_params.get("date")

        if raw_date:
            try:
                day = datetime.date.fromisoformat(raw_date)
            except ValueError as error:
                raise serializers.ValidationError(
                    {"detail": "The date must look like 2026-10-16."}
                ) from error
            queryset = queryset.filter(academic_year=current_academic_year(day))

        if school_class:
            queryset = queryset.filter(school_class_id=school_class)
        if academic_year:
            queryset = queryset.filter(academic_year_id=academic_year)

        return queryset

    @action(detail=False, methods=["post"], url_path="bulk")
    def bulk(self, request):
        """
        Puts several students in one class for one year.
        Only for students who have no class that year yet: moving a student
        would take their attendance and marks along to the other class.
        """
        students = request.data.get("students")
        # type() and not isinstance(), because True also counts as an int
        if (
            not isinstance(students, list)
            or not students
            or any(type(pk) is not int for pk in students)
        ):
            return Response({"detail": "Choose at least one student."}, status=400)

        try:
            school_class = SchoolClass.objects.get(pk=request.data.get("school_class"))
        except (SchoolClass.DoesNotExist, TypeError, ValueError):
            return Response({"detail": "Choose a class."}, status=400)
        try:
            year = AcademicYear.objects.get(pk=request.data.get("academic_year"))
        except (AcademicYear.DoesNotExist, TypeError, ValueError):
            return Response({"detail": "Choose a year."}, status=400)

        student_ids = set(students)
        found = User.objects.filter(pk__in=student_ids, role="STUDENT", is_active=True)
        if found.count() != len(student_ids):
            return Response(
                {"detail": "Some of these students no longer exist."}, status=400
            )

        taken = Enrollment.objects.filter(
            student__in=student_ids, academic_year=year
        ).select_related("student", "school_class")
        if taken:
            first = taken[0]
            name = first.student.get_full_name() or first.student.username
            if len(taken) == 1:
                reason = f"{name} is already in {first.school_class.name}"
            else:
                reason = f"{name} and {len(taken) - 1} more already have a class"
            return Response(
                {"detail": f"Nobody was enrolled. {reason} for {year.year}."},
                status=400,
            )

        # All or nothing: if one fails, none of them is saved
        try:
            with transaction.atomic():
                Enrollment.objects.bulk_create(
                    Enrollment(
                        student_id=pk, school_class=school_class, academic_year=year
                    )
                    for pk in sorted(student_ids)
                )
        except IntegrityError:
            return Response(
                {"detail": "Nobody was enrolled, because the list just changed. Try again."},
                status=400,
            )

        return Response({"enrolled": len(student_ids)}, status=201)

    @action(detail=False, methods=["get"], url_path="leavers")
    def leavers(self, request):
        """Who left before which year. Someone who got a class after all isn't one."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can see who is leaving."}, status=403
            )
        came_back = Enrollment.objects.filter(
            student=OuterRef("student"), academic_year=OuterRef("academic_year")
        )
        return Response(
            Leaver.objects.filter(~Exists(came_back)).values("student", "academic_year")
        )

    @action(detail=False, methods=["post"], url_path="arrange")
    def arrange(self, request):
        """
        Saves the board on the "Enroll students" page, for one year. Each move is
        {"student": 1, "from": null, "to": 5}, where a place is the id of a class,
        "leaving", or null for no class yet. "from" is where the administrator saw
        them, so that a change by someone else isn't overwritten.
        """

        def is_place(value):
            return value is None or value == "leaving" or type(value) is int

        moves = request.data.get("moves")
        if (
            not isinstance(moves, list)
            or not moves
            or not all(
                isinstance(move, dict)
                and type(move.get("student")) is int
                and "from" in move
                and "to" in move
                and is_place(move["from"])
                and is_place(move["to"])
                for move in moves
            )
            or len({move["student"] for move in moves}) != len(moves)
        ):
            return Response({"detail": "Move at least one student."}, status=400)

        try:
            year = AcademicYear.objects.get(pk=request.data.get("academic_year"))
        except (AcademicYear.DoesNotExist, TypeError, ValueError):
            return Response({"detail": "Choose a year."}, status=400)

        ids = [move["student"] for move in moves]
        students = User.objects.filter(role="STUDENT", is_active=True).in_bulk(ids)
        if len(students) != len(ids):
            return Response(
                {"detail": "Some of these students no longer exist."}, status=400
            )
        class_ids = {move["to"] for move in moves if type(move["to"]) is int}
        if SchoolClass.objects.filter(pk__in=class_ids).count() != len(class_ids):
            return Response(
                {"detail": "One of these classes no longer exists."}, status=400
            )

        def refuse(student, reason):
            name = student.get_full_name() or student.username
            return Response({"detail": f"Nothing was saved. {name} {reason}"}, status=400)

        # All or nothing: every move is checked before the first one is saved
        try:
            with transaction.atomic():
                enrolled = {
                    enrollment.student_id: enrollment
                    for enrollment in Enrollment.objects.select_for_update()
                    .filter(student__in=ids, academic_year=year)
                    .select_related("school_class")
                }
                leaving = set(
                    Leaver.objects.filter(
                        student__in=ids, academic_year=year
                    ).values_list("student_id", flat=True)
                )
                for move in moves:
                    student = students[move["student"]]
                    enrollment = enrolled.get(student.pk)
                    if enrollment:
                        place = enrollment.school_class_id
                    else:
                        place = "leaving" if student.pk in leaving else None
                    if place != move["from"]:
                        return refuse(student, "was just moved by someone else.")
                    # Without the enrollment, these would be deleted with it
                    if (
                        enrollment
                        and type(move["to"]) is not int
                        and (
                            enrollment.attendance_records.exists()
                            or enrollment.examination_marks.exists()
                        )
                    ):
                        return refuse(
                            student,
                            f"already has attendance or marks in "
                            f"{enrollment.school_class.name} for {year.year}.",
                        )

                Leaver.objects.filter(student__in=ids, academic_year=year).delete()
                for move in moves:
                    student_id, place = move["student"], move["to"]
                    if type(place) is int:
                        # The same enrollment moves, so its attendance and marks come along
                        Enrollment.objects.update_or_create(
                            student_id=student_id,
                            academic_year=year,
                            defaults={"school_class_id": place},
                        )
                        continue
                    if student_id in enrolled:
                        enrolled[student_id].delete()
                    if place == "leaving":
                        Leaver.objects.create(student_id=student_id, academic_year=year)
        except IntegrityError:
            return Response(
                {"detail": "Nothing was saved, because the list just changed. Try again."},
                status=400,
            )

        return Response({"saved": len(moves)})


class AttendanceViewSet(viewsets.ModelViewSet):
    queryset = Attendance.objects.all()
    serializer_class = AttendanceSerializer
    permission_classes = [IsClassTeacherOrAdmin]

    def get_queryset(self):
        user = self.request.user
        queryset = Attendance.objects.select_related("enrollment")

        # Who is allowed to see which records
        if user.role == "TEACHER":
            queryset = queryset.filter(enrollment__school_class__class_teacher=user)
        elif user.role == "STUDENT":
            queryset = queryset.filter(enrollment__student=user)
        # An admin sees everything.

        # Optional filters: /api/attendance/?date=2026-10-16&school_class=1
        date = self.request.query_params.get("date")
        school_class = self.request.query_params.get("school_class")

        if date:
            queryset = queryset.filter(date=date)
        if school_class:
            queryset = queryset.filter(enrollment__school_class_id=school_class)

        return queryset

    @action(detail=False, methods=["post"], url_path="bulk")
    def bulk(self, request):
        """Saves a whole day's attendance at once: new rows are created,
        rows that already exist are updated."""
        user = request.user
        raw_date = request.data.get("date")
        records = request.data.get("records")

        if not raw_date or not isinstance(records, list) or not records:
            return Response(
                {"detail": "A date and a list of records are required."},
                status=400,
            )

        try:
            day = datetime.date.fromisoformat(raw_date)
        except (TypeError, ValueError):
            return Response({"detail": "The date must look like 2026-10-16."}, status=400)

        if day > timezone.localdate():
            return Response(
                {"detail": "You can't record attendance for a future date."},
                status=400,
            )

        if not is_school_day(day):
            return Response({"detail": NO_SCHOOL}, status=400)

        # Check every record before saving anything
        valid_statuses = {value for value, _ in Attendance.Status.choices}
        for record in records:
            if not isinstance(record, dict) or record.get("status") not in valid_statuses:
                return Response(
                    {"detail": "Every record needs an enrollment and a valid status."},
                    status=400,
                )

        enrollments = Enrollment.objects.select_related("school_class").in_bulk(
            [record.get("enrollment") for record in records]
        )

        year = current_academic_year(day)
        for record in records:
            enrollment = enrollments.get(record.get("enrollment"))
            if enrollment is None:
                return Response({"detail": "One of the students was not found."}, status=400)

            # Someone enrolled for next year already isn't in the class yet
            if year is None or enrollment.academic_year_id != year.id:
                return Response(
                    {"detail": "One of the students is not in the class that year."},
                    status=400,
                )

            # A teacher can only save attendance for their own class
            if user.role == "TEACHER" and enrollment.school_class.class_teacher_id != user.id:
                return Response(
                    {"detail": "You can only record attendance for your own class."},
                    status=403,
                )

        # All or nothing: if anything fails, none of it is saved
        now = timezone.now()
        with transaction.atomic():
            saved = {
                attendance.enrollment_id: attendance
                for attendance in Attendance.objects.select_for_update().filter(
                    date=day, enrollment__in=enrollments
                )
            }
            for record in records:
                status = record["status"]
                reason = (record.get("reason") or "")[:255] if status == "EXCUSED" else ""
                # The office can add a reason for any student who is away. Saving
                # the class again, with nothing new about the student, keeps it.
                previous = saved.get(record["enrollment"])
                is_same = previous is not None and previous.status == status
                if is_same and (status != "EXCUSED" or "reason" not in record):
                    reason = previous.reason
                # Nothing new, so it stays marked by whoever marked it, and when
                if is_same and previous.reason == reason:
                    continue
                Attendance.objects.update_or_create(
                    enrollment_id=record["enrollment"],
                    date=day,
                    defaults={
                        "status": status,
                        "reason": reason,
                        "recorded_by": user,
                        "recorded_at": now,
                    },
                )

        return Response({"saved": len(records), "saved_at": now})



def student_profile_data(request, student):
    """Build the data shared by self and administrator student profiles."""
    enrollment = (
        Enrollment.objects.select_related("school_class", "academic_year")
        .filter(student=student)
        .order_by("-academic_year__year")
        .first()
    )

    attendance = {"PRESENT": 0, "ABSENT": 0, "LATE": 0, "EXCUSED": 0}
    if enrollment:
        rows = enrollment.attendance_records.values("status").annotate(total=Count("id"))
        for row in rows:
            attendance[row["status"]] = row["total"]

    guardians = [
        {
            "name": guardian.name,
            "relationship": guardian.relationship,
            "phone_number": guardian.phone_number,
            "email": guardian.email,
        }
        for guardian in student.guardians.all()
    ]

    return {
        "id": student.id,
        "username": student.username,
        "role": student.role,
        "full_name": student.get_full_name() or student.username,
        "photo": photo_url(request, student),
        "school_class": enrollment.school_class.name if enrollment else None,
        "school_class_id": enrollment.school_class_id if enrollment else None,
        "academic_year": enrollment.academic_year.year if enrollment else None,
        "admission_number": student.admission_number,
        "gender": student.get_gender_display() if student.gender else None,
        "residence": student.residence,
        "date_of_birth": student.date_of_birth,
        "attendance": attendance,
        "guardians": guardians,
    }


class MyProfileView(APIView):
    """Everything the profile page needs for the logged-in user. Administrators can
    also change theirs. The office does that for everyone else."""

    def get(self, request):
        return Response(self.data_of(request))

    def patch(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Ask the school office to change your details."}, status=403
            )
        serializer = EditTeacherSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(self.data_of(request))

    def data_of(self, request):
        data = student_profile_data(request, request.user)
        # The one the whole school is in, for the top bar
        year = current_academic_year(timezone.localdate())
        data["school_year"] = year.year if year else None
        data["language"] = request.user.language
        if request.user.role in ("ADMIN", "TEACHER"):
            data["email"] = request.user.email
            data["phone_number"] = request.user.phone_number
        if request.user.role == "ADMIN":
            data["first_name"] = request.user.first_name
            data["last_name"] = request.user.last_name
            data["gender_code"] = request.user.gender
        if request.user.role == "TEACHER":
            # Empty for someone who only teaches subjects, or has just joined
            data["class_teacher_of"] = list(
                request.user.classes_taught.values_list("name", flat=True)
            )
            data["teaches"] = classes_of(request.user)
        if request.user.role == "STUDENT":
            data["transcript"] = release_of(request.user)
        return data


class AdminStudentProfileView(APIView):
    """An administrator-facing student profile, which they can also edit."""

    def get(self, request, pk):
        return self.answer(request, pk)

    def patch(self, request, pk):
        return self.answer(request, pk, changes=request.data)

    def answer(self, request, pk, changes=None):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view student profiles."},
                status=403,
            )

        student = get_object_or_404(User, pk=pk, role="STUDENT", is_active=True)
        year = current_academic_year(timezone.localdate())
        if changes is not None:
            serializer = EditStudentSerializer(student, data=changes, partial=True)
            serializer.is_valid(raise_exception=True)
            # A new class is for this year, or for next year if they are already in it
            newest = student.enrollments.order_by("-academic_year__year").first()
            if newest and (year is None or newest.academic_year.year > year.year):
                class_year = newest.academic_year
            else:
                class_year = year
            if serializer.validated_data.get("school_class") and class_year is None:
                return Response(
                    {"school_class": ["Add an academic year first."]}, status=400
                )
            serializer.save(academic_year=class_year)

        data = student_profile_data(request, student)
        data.update(
            {
                "first_name": student.first_name,
                "last_name": student.last_name,
                "phone_number": student.phone_number,
                "gender_code": student.gender,
                "transcript": release_of(student),
                # False for someone who hasn't been enrolled this year yet
                "is_current_class": bool(year) and data["academic_year"] == year.year,
                "is_past_class": bool(year and data["academic_year"])
                and data["academic_year"] < year.year,
                "exams": student_exam_results(student),
            }
        )
        return Response(data)


class StudentDirectoryView(APIView):
    """Student directory for school administrators."""

    def get(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view the student directory."},
                status=403,
            )

        today = timezone.localdate()
        academic_year = current_academic_year(today)
        current_enrollments = Enrollment.objects.none()
        if academic_year:
            current_enrollments = (
                Enrollment.objects.filter(academic_year=academic_year)
                .select_related("school_class", "academic_year")
            )

        students = (
            User.objects.filter(role="STUDENT", is_active=True)
            .order_by("last_name", "first_name", "username")
            .prefetch_related(
                Prefetch(
                    "enrollments",
                    queryset=current_enrollments,
                    to_attr="directory_enrollments",
                )
            )
        )

        rows = []
        for student in students:
            enrollment = next(iter(student.directory_enrollments), None)
            rows.append(
                {
                    "id": student.pk,
                    "name": student.get_full_name() or student.username,
                    "admission_number": student.admission_number,
                    "gender": (
                        student.get_gender_display() if student.gender else None
                    ),
                    "phone_number": student.phone_number,
                    "photo": photo_url(request, student),
                    "class_name": (
                        enrollment.school_class.name if enrollment else None
                    ),
                    "academic_year": (
                        enrollment.academic_year.year if enrollment else None
                    ),
                }
            )

        return Response(
            {
                "academic_year": academic_year.year if academic_year else None,
                "students": rows,
                "total": len(rows),
            }
        )

    def post(self, request):
        """Adds a student, with their guardians and their class, in one go."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can add students."},
                status=403,
            )

        serializer = NewStudentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        details = dict(serializer.validated_data)
        guardians = details.pop("guardians")
        school_class = details.pop("school_class", None)
        year = details.pop("academic_year", None)

        # Django only keeps a scrambled version of the password, so this answer
        # is the only time anyone can read it.
        password = make_password()
        try:
            with transaction.atomic():
                student = User.objects.create_user(
                    username=make_username(details["first_name"], details["last_name"]),
                    password=password,
                    role="STUDENT",
                    **details,
                )
                Guardian.objects.bulk_create(
                    Guardian(student=student, **guardian) for guardian in guardians
                )
                if school_class:
                    Enrollment.objects.create(
                        student=student, school_class=school_class, academic_year=year
                    )
        except IntegrityError:
            # Someone else took the same admission number or username just now
            return Response(
                {"detail": "The student was not added. Please try again."}, status=400
            )

        return Response(
            {
                "id": student.pk,
                "name": student.get_full_name(),
                "username": student.username,
                "password": password,
                "photo": photo_url(request, student),
                "class_name": school_class.name if school_class else None,
                "academic_year": year.year if school_class else None,
            },
            status=201,
        )


def count_by_status(queryset):
    """Turns attendance rows into {"PRESENT": 28, "ABSENT": 2, ...}."""
    counts = {"PRESENT": 0, "ABSENT": 0, "LATE": 0, "EXCUSED": 0}
    for row in queryset.values("status").annotate(total=Count("id")):
        counts[row["status"]] = row["total"]
    return counts


class TeacherDashboardView(APIView):
    """Everything the teacher dashboard page needs, in one request."""

    def get(self, request):
        user = request.user

        if user.role != "TEACHER":
            return Response(
                {"detail": "Only teachers can view this dashboard."},
                status=403,
            )

        today = timezone.localdate()

        # The parts of the answer that don't depend on having a class
        base = {
            "first_name": user.first_name or user.username,
            "full_name": user.get_full_name() or user.username,
            "photo": photo_url(request, user),
            "today": today,
        }

        # The class this teacher is in charge of
        school_class = user.classes_taught.first()
        if not school_class:
            return Response(
                {
                    **base,
                    "school_class": None,
                    "teaches": classes_of(user),
                    "marks_to_enter": marks_to_enter(user),
                }
            )

        year = current_academic_year(today)

        enrollments = (
            Enrollment.objects.filter(school_class=school_class, academic_year=year)
            .select_related("student")
            .order_by("student__first_name", "student__username")
        )

        # Today's attendance
        todays_records = Attendance.objects.filter(
            enrollment__in=enrollments, date=today
        )
        status_by_enrollment = {r.enrollment_id: r.status for r in todays_records}
        today_counts = count_by_status(todays_records)
        marked_count = len(status_by_enrollment)

        # Late students did come to school, so they count as attended.
        attended = today_counts["PRESENT"] + today_counts["LATE"]
        rate = round(attended / marked_count * 100, 1) if marked_count else None

        # The last day BEFORE today that has any attendance records.
        # (So Monday compares with Friday, not with an empty Sunday.)
        previous_date = (
            Attendance.objects.filter(enrollment__in=enrollments, date__lt=today)
            .order_by("-date")
            .values_list("date", flat=True)
            .first()
        )

        previous = None
        if previous_date:
            previous = {
                "date": previous_date,
                "weekday": previous_date.strftime("%A"),
                "counts": count_by_status(
                    Attendance.objects.filter(
                        enrollment__in=enrollments, date=previous_date
                    )
                ),
            }


        # The last 7 days that have attendance (including today, if recorded)
        recent_dates = list(
            Attendance.objects.filter(enrollment__in=enrollments, date__lte=today)
            .order_by("-date")
            .values_list("date", flat=True)
            .distinct()[:7]
        )

        # Start every day at zero for each status, then fill in the real counts
        history_by_date = {
            d: {"PRESENT": 0, "ABSENT": 0, "LATE": 0, "EXCUSED": 0}
            for d in recent_dates
        }
        rows = (
            Attendance.objects.filter(
                enrollment__in=enrollments, date__in=recent_dates
            )
            .values("date", "status")
            .annotate(total=Count("id"))
        )
        for row in rows:
            history_by_date[row["date"]][row["status"]] = row["total"]

        history = [
            {"date": d, "weekday": d.strftime("%A"), "counts": history_by_date[d]}
            for d in sorted(recent_dates)  # oldest first, so the chart reads left to right
        ]

        students = [
            {
                "enrollment_id": e.id,
                "name": e.student.get_full_name() or e.student.username,
                "photo": photo_url(request, e.student),
                "status": status_by_enrollment.get(e.id),  # None = not marked
            }
            for e in enrollments
        ]

        return Response({
            **base,
            "school_class": school_class.name,
            "academic_year": year.year if year else None,
            "student_count": len(students),
            "marked": marked_count > 0,
            "marked_count": marked_count,
            "counts": today_counts,
            "rate": rate,
            "previous": previous,
            "history": history,
            "students": students,
        })



def empty_counts():
    return {"PRESENT": 0, "ABSENT": 0, "LATE": 0, "EXCUSED": 0}


class AdminDashboardView(APIView):
    """Whole-school numbers for the admin dashboard.

    "Present rate" everywhere means (present + late) divided by the
    students recorded, the same rule as the teacher dashboard."""

    def get(self, request):
        user = request.user

        if user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view this dashboard."},
                status=403,
            )

        today = timezone.localdate()

        year = current_academic_year(today)

        enrollments = (
            Enrollment.objects.filter(academic_year=year)
            if year
            else Enrollment.objects.none()
        )

        classes = list(
            SchoolClass.objects.select_related("class_teacher").order_by("name")
        )

        # How many students each class has this year: {class id: number}
        students_per_class = {
            row["school_class"]: row["total"]
            for row in enrollments.values("school_class").annotate(total=Count("id"))
        }

        # Today's attendance, counted per class and per status
        today_by_class = {}
        today_rows = (
            Attendance.objects.filter(enrollment__in=enrollments, date=today)
            .values("enrollment__school_class", "status")
            .annotate(total=Count("id"))
        )
        for row in today_rows:
            counts = today_by_class.setdefault(
                row["enrollment__school_class"], empty_counts()
            )
            counts[row["status"]] = row["total"]

        # One row per class for the table, and running totals for the school
        school_counts = empty_counts()
        class_rows = []

        for school_class in classes:
            student_count = students_per_class.get(school_class.id, 0)
            counts = today_by_class.get(school_class.id, empty_counts())
            recorded = sum(counts.values())

            if student_count == 0:
                status = "NO_STUDENTS"
            elif recorded == 0:
                status = "NOT_MARKED"
            elif recorded < student_count:
                status = "PARTLY_RECORDED"
            else:
                status = "RECORDED"

            attended = counts["PRESENT"] + counts["LATE"]
            teacher = school_class.class_teacher

            class_rows.append({
                "id": school_class.id,
                "name": school_class.name,
                "teacher": (teacher.get_full_name() or teacher.username) if teacher else None,
                "student_count": student_count,
                "recorded": recorded,
                "status": status,
                "rate": round(attended / recorded * 100, 1) if recorded else None,
            })

            for key, value in counts.items():
                school_counts[key] += value

        total_students = sum(students_per_class.values())
        total_recorded = sum(school_counts.values())
        school_attended = school_counts["PRESENT"] + school_counts["LATE"]

        # A class with no students can't record attendance, so it is left out
        classes_with_students = [c for c in class_rows if c["student_count"] > 0]
        classes_started = [c for c in classes_with_students if c["recorded"] > 0]

        # The school's last 7 days that have attendance, for the trend chart
        recent_dates = list(
            Attendance.objects.filter(enrollment__in=enrollments, date__lte=today)
            .order_by("-date")
            .values_list("date", flat=True)
            .distinct()[:7]
        )

        per_day = {d: empty_counts() for d in recent_dates}
        day_rows = (
            Attendance.objects.filter(enrollment__in=enrollments, date__in=recent_dates)
            .values("date", "status")
            .annotate(total=Count("id"))
        )
        for row in day_rows:
            per_day[row["date"]][row["status"]] = row["total"]

        trend = []
        for day in sorted(recent_dates):  # oldest first
            counts = per_day[day]
            recorded = sum(counts.values())
            attended = counts["PRESENT"] + counts["LATE"]
            trend.append({
                "date": day,
                "weekday": day.strftime("%A"),
                "recorded": recorded,
                "rate": round(attended / recorded * 100, 1) if recorded else None,
            })

        return Response({
            "today": today,
            "academic_year": year.year if year else None,
            "totals": {
                "students": total_students,
                "teachers": User.objects.filter(role="TEACHER", is_active=True).count(),
                "classes": len(classes),
                "subjects": Subject.objects.count(),
            },
            "attendance": {
                "counts": school_counts,
                "recorded": total_recorded,
                "not_marked": total_students - total_recorded,
                "rate": round(school_attended / total_recorded * 100, 1) if total_recorded else None,
                "classes_total": len(classes_with_students),
                "classes_recorded": len(classes_started),
            },
            "trend": trend,
            "classes": class_rows,
        })



class PeriodViewSet(viewsets.ModelViewSet):
    queryset = Period.objects.all()
    serializer_class = PeriodSerializer
    permission_classes = [IsAdminOrReadOnly]


class LessonViewSet(viewsets.ModelViewSet):
    queryset = Lesson.objects.all()
    serializer_class = LessonSerializer
    permission_classes = [IsAdminOrReadOnly]  # everyone can look, only admins change

    def get_queryset(self):
        queryset = Lesson.objects.select_related(
            "term", "school_class", "period", "subject", "teacher"
        )
        # Who is allowed to see which lessons
        user = self.request.user
        if user.role == "TEACHER":
            queryset = queryset.filter(teacher=user)
        elif user.role == "STUDENT":
            # Lessons of the class this student is enrolled in, in that term's year.
            # Both conditions are in one filter(), so they apply to the same enrollment.
            queryset = queryset.filter(
                school_class__enrollments__student=user,
                school_class__enrollments__academic_year=F("term__academic_year"),
            )
        elif user.role != "ADMIN":
            queryset = queryset.none()
        # Optional filters: /api/lessons/?term=1&school_class=2
        filters = {
            "term": "term_id",
            "school_class": "school_class_id",
            "teacher": "teacher_id",
            "period": "period_id",
            "day": "day",
        }
        for param, field in filters.items():
            value = self.request.query_params.get(param)
            if value and value.isdigit():
                queryset = queryset.filter(**{field: value})

        return queryset

    @action(detail=False, methods=["post"], url_path="save-cell")
    def save_cell(self, request):
        """Fills one box of the grid: creates the lesson, or replaces
        whatever is already in that box."""
        data = request.data

        try:
            term = Term.objects.get(id=data.get("term"))
            school_class = SchoolClass.objects.get(id=data.get("school_class"))
            period = Period.objects.get(id=data.get("period"))
            subject = Subject.objects.get(id=data.get("subject"))
            teacher = User.objects.get(id=data.get("teacher"), role="TEACHER")
            day = int(data.get("day"))
        except (ObjectDoesNotExist, ValueError, TypeError):
            return Response(
                {"detail": "Choose a subject and a teacher for this lesson."},
                status=400,
            )

        if day not in Lesson.Day.values:
            return Response({"detail": "That is not a school day."}, status=400)

        if not period.is_lesson:
            return Response(
                {"detail": "Lessons can't be placed in a break."}, status=400
            )

        is_double = data.get("is_double", False)
        if not isinstance(is_double, bool):
            return Response(
                {"detail": "The double-lesson option must be true or false."},
                status=400,
            )

        teacher_name = teacher.get_full_name() or teacher.username

        # Is this teacher already teaching a DIFFERENT class in this slot?
        clash = (
            Lesson.objects.filter(term=term, teacher=teacher, day=day, period=period)
            .exclude(school_class=school_class)
            .select_related("school_class")
            .first()
        )
        if clash:
            return Response(
                {
                    "detail": f"{teacher_name} is already teaching "
                    f"{clash.school_class.name} in that period."
                },
                status=400,
            )

        try:
            with transaction.atomic():
                lesson, created = Lesson.objects.get_or_create(
                    term=term,
                    school_class=school_class,
                    day=day,
                    period=period,
                    defaults={
                        "subject": subject,
                        "teacher": teacher,
                        "room": (data.get("room") or "")[:50],
                        "is_double": is_double,
                    },
                )
                if not created:
                    lesson.subject = subject
                    lesson.teacher = teacher
                    lesson.room = (data.get("room") or "")[:50]
                    lesson.is_double = is_double
                lesson.clean()
                lesson.save()
        except ValidationError as error:
            return Response(
                {"detail": " ".join(error.messages)},
                status=400,
            )
        except IntegrityError:
            # Someone else filled the slot a moment ago
            return Response(
                {"detail": "That slot was just taken. Please try again."},
                status=400,
            )

        return Response(
            LessonSerializer(lesson).data, status=201 if created else 200
        )

    @action(detail=False, methods=["get", "post"], url_path="copy")
    def copy(self, request):
        """GET ?to=<term>: the terms it can be filled from.
        POST {from, to}: fills it, and returns the new lessons."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can import a timetable."}, status=403
            )
        is_post = request.method == "POST"
        ids = request.data if is_post else request.query_params
        try:
            target = Term.objects.get(pk=ids.get("to"))
            source = Term.objects.get(pk=ids.get("from")) if is_post else None
        except (Term.DoesNotExist, ValueError, TypeError):
            return Response({"detail": "Choose a term."}, status=400)

        if not is_post:
            return Response(list_sources(target))
        try:
            lessons = copy_lessons(source, target)
        except CopyError as error:
            return Response({"detail": str(error)}, status=400)
        return Response(LessonSerializer(lessons, many=True).data, status=201)


class TeacherListView(APIView):
    """Teachers available to administrators."""

    def get(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can see this list."}, status=403
            )

        teachers = list(
            User.objects.filter(role="TEACHER", is_active=True).order_by(
                "first_name", "last_name", "username"
            )
        )
        class_teacher_rows = SchoolClass.objects.filter(
            class_teacher_id__in=[teacher.pk for teacher in teachers]
        ).order_by("name").values_list("class_teacher_id", "name")
        classes_by_teacher = {}
        for teacher_id, class_name in class_teacher_rows:
            classes_by_teacher.setdefault(teacher_id, []).append(class_name)

        return Response(
            [
                {
                    "id": teacher.pk,
                    "name": teacher.get_full_name() or teacher.username,
                    "email": teacher.email,
                    "gender": teacher.get_gender_display() if teacher.gender else None,
                    "phone_number": teacher.phone_number,
                    "photo": photo_url(request, teacher),
                    "class_teacher_classes": classes_by_teacher.get(teacher.pk, []),
                    "is_class_teacher": bool(classes_by_teacher.get(teacher.pk)),
                }
                for teacher in teachers
            ]
        )

    def post(self, request):
        """Adds a teacher, with their class and their subjects, in one go."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can add teachers."}, status=403
            )

        serializer = NewTeacherSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            teacher, password = add_teacher(serializer.validated_data)
        except SubjectError as error:
            return Response({"detail": str(error)}, status=400)
        except IntegrityError:
            # Someone else took the same username just now
            return Response(
                {"detail": "The teacher was not added. Please try again."}, status=400
            )

        return Response(
            {
                "id": teacher.pk,
                "name": teacher.get_full_name(),
                "username": teacher.username,
                "password": password,
                "photo": photo_url(request, teacher),
                "class_teacher_of": list(
                    teacher.classes_taught.values_list("name", flat=True)
                ),
            },
            status=201,
        )


class TeacherDetailView(APIView):
    """An administrator-facing teacher profile, which they can also edit."""

    def get(self, request, pk):
        return self.answer(request, pk)

    def patch(self, request, pk):
        return self.answer(request, pk, changes=request.data)

    def answer(self, request, pk, changes=None):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can view teacher profiles."},
                status=403,
            )

        try:
            teacher = User.objects.get(
                pk=pk,
                role="TEACHER",
                is_active=True,
            )
        except User.DoesNotExist:
            return Response({"detail": "Teacher not found."}, status=404)

        if changes is not None:
            serializer = EditTeacherSerializer(teacher, data=changes, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()

        class_teacher_classes = list(
            teacher.classes_taught.order_by("name").values_list("name", flat=True)
        )
        teaching_assignments = list(
            Lesson.objects.filter(teacher=teacher)
            .values(
                "subject_id",
                class_id=F("school_class_id"),
                class_name=F("school_class__name"),
                subject_name=F("subject__name"),
            )
            .distinct()
            .order_by("class_name", "subject_name")
        )

        return Response(
            {
                "id": teacher.pk,
                "name": teacher.get_full_name() or teacher.username,
                "first_name": teacher.first_name,
                "last_name": teacher.last_name,
                "username": teacher.username,
                "email": teacher.email,
                "phone_number": teacher.phone_number,
                "gender": teacher.get_gender_display() if teacher.gender else None,
                "gender_code": teacher.gender,
                "residence": teacher.residence,
                "date_of_birth": teacher.date_of_birth,
                "photo": photo_url(request, teacher),
                "class_teacher_classes": class_teacher_classes,
                "is_class_teacher": bool(class_teacher_classes),
                "teaching_assignments": teaching_assignments,
            }
        )



class MyTimetableView(APIView):
    """A teacher's own week, or a student's class week, for the current term."""

    def get(self, request):
        user = request.user

        if user.role not in ("TEACHER", "STUDENT"):
            return Response(
                {"detail": "Administrators use the timetable editor."}, status=403
            )

        today = timezone.localdate()

        term = current_term(today)

        result = {
            "role": user.role,
            "today": today,
            "term": None,
            "school_class": None,
            "periods": PeriodSerializer(Period.objects.all(), many=True).data,
            "lessons": [],
        }

        if term is None:
            return Response(result)

        result["term"] = {
            "id": term.id,
            "label": f"{term.get_name_display()} {term.academic_year.year}",
        }

        lessons = Lesson.objects.filter(term=term).select_related(
            "school_class", "period", "subject", "teacher"
        )

        if user.role == "TEACHER":
            lessons = lessons.filter(teacher=user)
        else:
            enrollment = (
                Enrollment.objects.select_related("school_class")
                .filter(student=user, academic_year=term.academic_year)
                .first()
            )
            if enrollment is None:
                return Response(result)  # not in a class this year

            result["school_class"] = enrollment.school_class.name
            lessons = lessons.filter(school_class=enrollment.school_class)

        result["lessons"] = LessonSerializer(lessons, many=True).data
        return Response(result)