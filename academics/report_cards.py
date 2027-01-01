"""The class teacher's report cards: every student of a released exam, and a comment for each."""
from collections import defaultdict
from decimal import Decimal

from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .examination_views import _previous_percentages, grade_for_percentage
from .models import Attendance, Enrollment, Examination, ExaminationMark, ReportComment
from .subject_teachers import name_of

TWO_PLACES = Decimal("0.01")


class IsTeacher(permissions.BasePermission):
    message = "Report cards are for the class teacher."

    def has_permission(self, request, view):
        return request.user.role == "TEACHER"


class CommentSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=300, allow_blank=True)


def _own_exam(request, pk):
    """A released exam of a class they are the class teacher of."""
    return get_object_or_404(
        Examination.objects.select_related(
            "school_class__class_teacher", "term__academic_year"
        ),
        pk=pk,
        school_class__class_teacher=request.user,
        released_at__isnull=False,
    )


def _attendance(enrollments, term):
    """The percentage of the term's marked days each was here. Late counts as here."""
    days = defaultdict(dict)
    counts = (
        Attendance.objects.filter(
            enrollment__in=enrollments, date__range=(term.start_date, term.end_date)
        )
        .order_by()
        .values_list("enrollment_id", "status")
        .annotate(Count("id"))
    )
    for enrollment_id, status, count in counts:
        days[enrollment_id][status] = count
    status = Attendance.Status
    return {
        enrollment_id: round(
            (row.get(status.PRESENT, 0) + row.get(status.LATE, 0)) / sum(row.values()) * 100
        )
        for enrollment_id, row in days.items()
    }


class ReportCardsView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsTeacher]

    def get(self, request, pk):
        exam = _own_exam(request, pk)
        class_name = exam.school_class.name
        subjects = list(exam.exam_subjects.select_related("subject"))
        percentages = defaultdict(dict)
        enrollments = {}
        for mark in ExaminationMark.objects.filter(
            examination_subject__in=subjects
        ).select_related("enrollment__student", "examination_subject"):
            paper = mark.examination_subject
            enrollments[mark.enrollment_id] = mark.enrollment
            percentages[mark.enrollment_id][paper.subject_id] = (
                mark.score / paper.max_score * 100
            ).quantize(TWO_PLACES)

        attendance = _attendance(list(enrollments), exam.term)
        comments = dict(exam.report_comments.values_list("enrollment_id", "text"))
        before = _previous_percentages(
            exam,
            [enrollment.student_id for enrollment in enrollments.values()],
            [paper.subject_id for paper in subjects],
        )

        students = []
        for enrollment in enrollments.values():
            student = enrollment.student
            own = percentages[enrollment.pk]
            rows = []
            for paper in subjects:
                percentage = own.get(paper.subject_id)  # None: absent
                level, points = (
                    (None, None)
                    if percentage is None
                    else grade_for_percentage(class_name, percentage)
                )
                previous = before.get(student.pk, {}).get(paper.subject_id)
                rows.append(
                    {
                        "subject": paper.subject_id,
                        "name": paper.subject.name,
                        "mark": None if percentage is None else float(percentage),
                        "level": level,
                        "points": points,
                        "last": None if previous is None else round(previous, 2),
                    }
                )
            mean = (sum(own.values()) / len(own)).quantize(TWO_PLACES)
            points = [row["points"] for row in rows if row["points"] is not None]
            students.append(
                {
                    "enrollment": enrollment.pk,
                    "name": name_of(student),
                    "photo": (
                        request.build_absolute_uri(student.photo.url) if student.photo else None
                    ),
                    "admission_number": student.admission_number,
                    "mean": float(mean),
                    "level": grade_for_percentage(class_name, mean)[0],
                    "points": sum(points) if points else None,
                    "attendance": attendance.get(enrollment.pk),
                    "comment": comments.get(enrollment.pk, ""),
                    "subjects": rows,
                }
            )
        students.sort(key=lambda row: row["name"].casefold())

        return Response(
            {
                "id": exam.pk,
                "title": exam.title,
                "term_label": f"{exam.term.get_name_display()} {exam.term.academic_year.year}",
                "class_name": class_name,
                "class_teacher": name_of(exam.school_class.class_teacher),
                "students": students,
            }
        )


class ReportCommentView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsTeacher]

    def put(self, request, pk, enrollment_pk):
        exam = _own_exam(request, pk)
        # Only for someone who sat it, because only they have a report card
        enrollment = get_object_or_404(
            Enrollment.objects.filter(
                examination_marks__examination_subject__examination=exam
            ).distinct(),
            pk=enrollment_pk,
        )
        serializer = CommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        text = serializer.validated_data["text"]
        if text:
            ReportComment.objects.update_or_create(
                examination=exam, enrollment=enrollment, defaults={"text": text}
            )
        else:
            ReportComment.objects.filter(examination=exam, enrollment=enrollment).delete()
        return Response({"text": text})
