"""A student's transcript: every released exam of all their years at the school.

It belongs to the school, so a student only gets it once the office allows it.
"""
from collections import defaultdict
from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User

from .examination_views import grade_for_percentage
from .models import (
    Examination,
    ExaminationAbsence,
    ExaminationMark,
    TranscriptRelease,
)
from .subject_teachers import name_of

TWO_PLACES = Decimal("0.01")


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "ADMIN"


def release_of(student):
    """When it was allowed and by whom, or None."""
    release = (
        TranscriptRelease.objects.filter(student=student).select_related("allowed_by").first()
    )
    if release is None:
        return None
    return {
        "allowed_at": release.allowed_at,
        "allowed_by": name_of(release.allowed_by) if release.allowed_by else None,
    }


def _result(percentage, class_name):
    percentage = percentage.quantize(TWO_PLACES)
    return {"percentage": percentage, "grade": grade_for_percentage(class_name, percentage)[0]}


def _terms(student):
    """One table for each term: a row for every learning area, a column for every exam."""
    papers = {"examination_subject__examination__released_at__isnull": False}
    marks = {
        (mark.examination_subject.examination_id, mark.examination_subject.subject.name): (
            mark.score / mark.examination_subject.max_score * 100
        )
        for mark in ExaminationMark.objects.filter(
            enrollment__student=student, **papers
        ).select_related("examination_subject__subject")
    }
    absences = set(
        ExaminationAbsence.objects.filter(enrollment__student=student, **papers).values_list(
            "examination_subject__examination_id", "examination_subject__subject__name"
        )
    )

    exams = defaultdict(list)
    for exam in (
        Examination.objects.filter(pk__in={pk for pk, _ in [*marks, *absences]})
        .select_related("term__academic_year", "school_class")
        .order_by("term__start_date", "created_at", "pk")
    ):
        exams[exam.term, exam.school_class.name].append(exam)

    terms = []
    for (term, class_name), columns in exams.items():
        taken = {exam.pk for exam in columns}
        subjects = sorted({name for pk, name in [*marks, *absences] if pk in taken})
        rows = []
        for name in subjects:
            results = []
            for exam in columns:
                if (exam.pk, name) in marks:
                    results.append(_result(marks[exam.pk, name], class_name))
                elif (exam.pk, name) in absences:
                    results.append("absent")
                else:
                    results.append(None)
            rows.append({"name": name, "results": results})

        means = []
        for exam in columns:
            scores = [score for (pk, _), score in marks.items() if pk == exam.pk]
            means.append(
                _result(sum(scores) / len(scores), class_name) if scores else None
            )
        terms.append(
            {
                "year": term.academic_year.year,
                "class_name": class_name,
                "name": term.get_name_display(),
                "exams": [exam.title for exam in columns],
                "subjects": rows,
                "means": means,
            }
        )
    return terms


class TranscriptView(APIView):
    """GET. For an administrator always, for the student once it is allowed."""

    def get(self, request, pk):
        user = request.user
        if user.role != "ADMIN":
            if user.role != "STUDENT" or user.pk != pk or release_of(user) is None:
                raise PermissionDenied("Ask the school office for your transcript.")
        student = get_object_or_404(User, pk=pk, role="STUDENT", is_active=True)
        return Response(
            {
                "name": name_of(student),
                "admission_number": student.admission_number,
                "date_of_birth": student.date_of_birth,
                "gender": student.get_gender_display() if student.gender else None,
                "terms": _terms(student),
            }
        )


class TranscriptReleaseView(APIView):
    """PUT allows the student to download it, DELETE stops that."""

    permission_classes = [IsAdmin]

    def put(self, request, pk):
        student = get_object_or_404(User, pk=pk, role="STUDENT", is_active=True)
        TranscriptRelease.objects.get_or_create(
            student=student, defaults={"allowed_by": request.user}
        )
        return Response(release_of(student))

    def delete(self, request, pk):
        TranscriptRelease.objects.filter(student=pk).delete()
        return Response(status=204)
