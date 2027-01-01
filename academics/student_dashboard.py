"""The student's dashboard: lessons, the latest results and this term's attendance."""
import datetime
from decimal import Decimal

from django.db.models import Count
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .examination_views import _student_exam_history, grade_for_percentage
from .models import Attendance, Enrollment, Lesson, Period, Term
from .school_year import current_term

EXAMS_SHOWN = 5


class IsStudent(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "STUDENT"


def _with_times(lessons, periods):
    """One day's lessons in order, each with the time it starts and ends."""
    by_period = {lesson.period_id: lesson for lesson in lessons}
    day = []
    for index, period in enumerate(periods):
        lesson = by_period.get(period.pk)
        if lesson is None:
            continue
        end = period.end_time
        # A double lesson runs on through the next period
        following = periods[index + 1] if index + 1 < len(periods) else None
        if (
            lesson.is_double
            and following
            and following.is_lesson
            and following.start_time == period.end_time
        ):
            end = following.end_time
        day.append(
            {
                "id": lesson.pk,
                "start": f"{period.start_time:%H:%M}",
                "end": f"{end:%H:%M}",
                "subject": lesson.subject.name,
                "teacher": lesson.teacher.get_full_name() or lesson.teacher.username,
            }
        )
    return day


def _school_days(student, today):
    """Today if it has lessons, and the next day that does.

    The next one can be in another term, or in another year with another class.
    """
    periods = list(Period.objects.all())
    days = []
    for term in Term.objects.filter(end_date__gte=today).order_by("start_date"):
        enrollment = Enrollment.objects.filter(
            student=student, academic_year=term.academic_year_id
        ).first()
        if enrollment is None:
            continue
        week = {}
        for lesson in Lesson.objects.filter(
            term=term, school_class=enrollment.school_class_id
        ).select_related("subject", "teacher"):
            week.setdefault(lesson.day, []).append(lesson)

        first = max(today, term.start_date)
        # Eight days, as a class can have lessons on one weekday only
        for offset in range(8):
            date = first + datetime.timedelta(days=offset)
            if date > term.end_date:
                break
            lessons = _with_times(week.get(date.isoweekday(), []), periods)
            if not lessons:
                continue
            days.append({"date": date, "lessons": lessons})
            if date > today:
                return days
    return days


def _latest_results(student):
    """The newest released exam, and the exams of the same year up to it."""
    history = _student_exam_history(student)
    if not history:
        return None

    latest = history[-1]
    mean = Decimal(latest["student_average_percentage"])
    level, _ = grade_for_percentage(latest["class_name"], mean)
    subjects = sorted(
        latest["subjects"],
        key=lambda item: Decimal(item["student_percentage"]),
        reverse=True,
    )

    def describe(subject):
        return {
            "name": subject["subject_name"],
            "percentage": float(subject["student_percentage"]),
            "level": subject["grade"],
        }

    return {
        "title": latest["title"],
        "term_label": latest["term_label"],
        "mean": float(mean),
        "level": level,
        "best": describe(subjects[0]),
        "lowest": describe(subjects[-1]) if len(subjects) > 1 else None,
        "exams": [
            {
                "id": exam["id"],
                "title": exam["title"],
                "term_label": exam["term_label"],
                "mean": float(exam["student_average_percentage"]),
            }
            for exam in history
            if exam["enrollment"] == latest["enrollment"]
        ][-EXAMS_SHOWN:],
    }


def _term_attendance(student, today):
    """None before the class teacher has marked a day. Late counts as present."""
    term = current_term(today)
    if term is None:
        return None
    counts = dict(
        Attendance.objects.filter(
            enrollment__student=student,
            enrollment__academic_year=term.academic_year_id,
            date__range=(term.start_date, min(today, term.end_date)),
        )
        .order_by()
        .values_list("status")
        .annotate(Count("id"))
    )
    marked = sum(counts.values())
    if not marked:
        return None
    status = Attendance.Status
    attended = counts.get(status.PRESENT, 0) + counts.get(status.LATE, 0)
    return {
        "term": term.get_name_display(),
        "is_over": today > term.end_date,
        "rate": round(attended / marked * 100, 1),
        "absent": counts.get(status.ABSENT, 0),
        "late": counts.get(status.LATE, 0),
        "excused": counts.get(status.EXCUSED, 0),
    }


class StudentDashboardView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        today = timezone.localdate()
        return Response(
            {
                "days": _school_days(request.user, today),
                "results": _latest_results(request.user),
                "attendance": _term_attendance(request.user, today),
            }
        )
