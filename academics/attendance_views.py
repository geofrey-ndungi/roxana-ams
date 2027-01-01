"""The admin's Attendance page: the whole school on one day, or one class."""
import datetime

from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Guardian

from .models import Attendance, Enrollment, SchoolClass, Term, is_school_day
from .school_year import current_academic_year, current_term

DAYS_SHOWN = 10  # two school weeks
WEEKS_SHOWN = 14
AWAY = [Attendance.Status.ABSENT, Attendance.Status.EXCUSED, Attendance.Status.LATE]


class IsAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "ADMIN"


def _name(user):
    return user.get_full_name() or user.username


def _photo(request, user):
    return request.build_absolute_uri(user.photo.url) if user.photo else None


def _asked_day(request):
    today = timezone.localdate()
    raw_date = request.query_params.get("date")
    if not raw_date:
        return today
    try:
        day = datetime.date.fromisoformat(raw_date)
    except ValueError as error:
        raise serializers.ValidationError(
            {"detail": "The date must look like 2026-10-16."}
        ) from error
    if day > today:
        raise serializers.ValidationError({"detail": "That day hasn't come yet."})
    return day


def _rate(attended, marked):
    return round(attended / marked * 100, 1) if marked else None


def _school_days(today):
    """Every weekday with attendance, the oldest first. Late counts as present."""
    rows = (
        Attendance.objects.filter(date__lte=today)
        .values("date")
        .annotate(
            marked=Count("id"),
            attended=Count(
                "id",
                filter=Q(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]),
            ),
        )
        .order_by("date")
    )
    return [row for row in rows if is_school_day(row["date"])]


def _days_around(day, school_days):
    """The last ten school days. For an older day, the ten that start with it."""
    days = [
        {"date": row["date"], "rate": _rate(row["attended"], row["marked"])}
        for row in school_days
    ]
    if all(item["date"] != day for item in days):
        days.append({"date": day, "rate": None})
        days.sort(key=lambda item: item["date"])
    last = days[-DAYS_SHOWN:]
    if day >= last[0]["date"]:
        return last
    return [item for item in days if item["date"] >= day][:DAYS_SHOWN]


def _weeks_of_term(day, school_days):
    """One number per week, for the term of that day and the break after it."""
    term = current_term(day)
    if term is None:
        return []
    following = (
        Term.objects.filter(start_date__gt=term.start_date).order_by("start_date").first()
    )
    weeks = {}
    for row in school_days:
        if row["date"] < term.start_date:
            continue
        if following and row["date"] >= following.start_date:
            break
        monday = row["date"] - datetime.timedelta(days=row["date"].weekday())
        week = weeks.setdefault(monday, {"attended": 0, "marked": 0})
        week["attended"] += row["attended"]
        week["marked"] += row["marked"]
    return [
        {"date": monday, "rate": _rate(week["attended"], week["marked"])}
        for monday, week in weeks.items()
    ][-WEEKS_SHOWN:]


class AdminAttendanceView(APIView):
    """GET /api/admin/attendance/?date=2026-10-16"""

    permission_classes = [IsAdmin]

    def get(self, request):
        day = _asked_day(request)
        today = timezone.localdate()
        year = current_academic_year(day)

        students = dict(
            Enrollment.objects.filter(academic_year=year)
            .order_by()
            .values_list("school_class")
            .annotate(total=Count("id"))
        )
        records = Attendance.objects.filter(date=day, enrollment__academic_year=year)
        counts = {}
        for class_id, status, total in (
            records.order_by()
            .values_list("enrollment__school_class", "status")
            .annotate(total=Count("id"))
        ):
            counts.setdefault(class_id, {})[status] = total

        classes = [
            {
                "id": school_class.id,
                "name": school_class.name,
                "teacher": (
                    _name(school_class.class_teacher) if school_class.class_teacher else None
                ),
                "students": students.get(school_class.id, 0),
                "counts": {
                    status: counts.get(school_class.id, {}).get(status, 0)
                    for status in Attendance.Status.values
                },
            }
            for school_class in SchoolClass.objects.select_related("class_teacher")
        ]

        away = (
            records.filter(status__in=AWAY)
            .select_related("enrollment__student", "enrollment__school_class")
            .prefetch_related(
                Prefetch(
                    "enrollment__student__guardians",
                    queryset=Guardian.objects.order_by("id"),
                )
            )
        )
        school_days = _school_days(today)

        return Response({
            "date": day,
            "today": today,
            "classes": classes,
            "away": [self.describe_away(request, record) for record in away],
            "days": _days_around(day, school_days),
            "weeks": _weeks_of_term(day, school_days),
        })

    @staticmethod
    def describe_away(request, record):
        student = record.enrollment.student
        guardian = next(iter(student.guardians.all()), None)
        return {
            "id": record.id,
            "student_id": student.id,
            "name": _name(student),
            "photo": _photo(request, student),
            "class_name": record.enrollment.school_class.name,
            "status": record.status,
            "reason": record.reason,
            "parent": (
                {"name": guardian.name, "phone": guardian.phone_number} if guardian else None
            ),
        }


class AdminClassAttendanceView(APIView):
    """GET /api/admin/attendance/classes/3/?date=2026-10-16"""

    permission_classes = [IsAdmin]

    def get(self, request, pk):
        day = _asked_day(request)
        school_class = get_object_or_404(SchoolClass, pk=pk)
        enrollments = (
            Enrollment.objects.filter(
                school_class=school_class, academic_year=current_academic_year(day)
            )
            .select_related("student")
            .order_by("student__first_name", "student__last_name", "student__username")
        )
        records = {
            record.enrollment_id: record
            for record in Attendance.objects.filter(
                date=day, enrollment__in=enrollments
            ).select_related("recorded_by")
        }
        # More than one when the office changed what the teacher marked. Each with
        # the last time they did, or None when it was before we kept the time.
        markers = {}
        for record in records.values():
            if record.recorded_by:
                times = markers.setdefault(record.recorded_by, [])
                if record.recorded_at:
                    times.append(record.recorded_at)

        return Response({
            "date": day,
            "today": timezone.localdate(),
            "name": school_class.name,
            "marked_by": [
                {
                    "name": "you" if marker == request.user else _name(marker),
                    "at": max(markers[marker], default=None),
                }
                for marker in sorted(
                    markers, key=lambda marker: (marker == request.user, _name(marker))
                )
            ],
            "students": [
                {
                    "enrollment": enrollment.id,
                    "name": _name(enrollment.student),
                    "photo": _photo(request, enrollment.student),
                    "status": (
                        records[enrollment.id].status if enrollment.id in records else None
                    ),
                }
                for enrollment in enrollments
            ],
        })
