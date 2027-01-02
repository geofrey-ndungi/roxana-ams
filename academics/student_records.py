"""What a student sees about themselves besides the dashboard: attendance and report cards."""
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .examination_views import student_exam_results
from .models import Attendance, Term
from .student_dashboard import IsStudent
from .views import present_rate


def attendance_by_term(student, today):
    """The terms in which the student was marked, the newest first."""
    records = list(
        Attendance.objects.filter(enrollment__student=student, date__lte=today)
        .select_related("enrollment__school_class")
        .order_by("date")
    )
    if not records:
        return []

    terms = []
    for term in (
        Term.objects.filter(
            start_date__lte=records[-1].date, end_date__gte=records[0].date
        )
        .select_related("academic_year")
        .order_by("-start_date")
    ):
        marked = [
            record
            for record in records
            if term.start_date <= record.date <= term.end_date
            and record.enrollment.academic_year_id == term.academic_year_id
        ]
        if not marked:
            continue
        counts = dict.fromkeys(Attendance.Status.values, 0)
        for record in marked:
            counts[record.status] += 1
        terms.append(
            {
                "id": term.pk,
                "name": term.get_name_display(),
                "year": term.academic_year.year,
                "start_date": term.start_date,
                "end_date": term.end_date,
                "school_class": marked[-1].enrollment.school_class.name,
                "counts": counts,
                "rate": present_rate(counts),
                "days": [
                    {"date": record.date, "status": record.status, "reason": record.reason}
                    for record in marked
                ],
            }
        )
    return terms


class StudentAttendanceView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        today = timezone.localdate()
        return Response({"today": today, "terms": attendance_by_term(request.user, today)})


class StudentReportCardsView(APIView):
    """The list of report cards, one for each released exam the student sat."""

    permission_classes = [IsStudent]

    def get(self, request):
        return Response(student_exam_results(request.user))
