"""How a teacher's own papers went in one examination: a subject in a class is a paper.

Only their papers, in the classes whose results are released. Of the other learning areas
they only get the mean of the whole class, to compare with.
"""

from collections import defaultdict

from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.photos import photo_url

from .examination_views import _levels, _name, grade_for_percentage
from .models import Enrollment, Examination, ExaminationMark, ExaminationSubject
from .school_analytics import _average, _natural, _rounded, _sittings, _term


def teacher_analytics(examination, request):
    sittings, here = _sittings(examination)
    exams = {exam.id: exam for exam in sittings[here] if exam.released_at}
    papers = sorted(
        ExaminationSubject.objects.filter(
            examination__in=exams, teacher=request.user
        ).select_related("subject"),
        key=lambda paper: (
            paper.subject.name,
            _natural(exams[paper.examination_id].school_class.name),
        ),
    )
    if not papers:
        return None
    mine = {paper.examination_id for paper in papers}

    # Everyone in the class, and who sat the exam there and has left it since
    class_exam = {exams[pk].school_class_id: pk for pk in mine}
    rosters = {pk: {} for pk in mine}
    for enrollment in Enrollment.objects.filter(
        school_class__in=class_exam, academic_year=examination.term.academic_year
    ).select_related("student"):
        rosters[class_exam[enrollment.school_class_id]][enrollment.student_id] = enrollment
    for exam_id, roster in rosters.items():
        for enrollment in (
            Enrollment.objects.filter(
                examination_marks__examination_subject__examination=exam_id
            )
            .select_related("student")
            .distinct()
        ):
            roster.setdefault(enrollment.student_id, enrollment)

    # Percentages by subject, of each student in each sitting. These students then, also
    # when they were in another class.
    marks = [defaultdict(dict) for _ in sittings]
    now = defaultdict(lambda: defaultdict(dict))  # the same for this one, by exam
    grades = {}
    position = {
        exam.id: index
        for index, row in enumerate(sittings)
        for exam in row
        if exam.released_at
    }
    rows = ExaminationMark.objects.filter(
        examination_subject__examination__in=position,
        enrollment__student__in={pk for roster in rosters.values() for pk in roster},
    ).values_list(
        "examination_subject__examination_id",
        "examination_subject__subject_id",
        "enrollment__student_id",
        "score",
        "examination_subject__max_score",
    )
    for exam_id, subject_id, student_id, score, max_score in rows.order_by():
        percentage = score / max_score * 100
        if position[exam_id] != here:
            marks[position[exam_id]][student_id][subject_id] = float(percentage)
        elif exam_id in mine:
            now[exam_id][student_id][subject_id] = float(percentage)
            grade, _ = grade_for_percentage(exams[exam_id].school_class.name, percentage)
            grades[exam_id, student_id, subject_id] = grade

    def in_sitting(index, exam_id):
        return now[exam_id] if index == here else marks[index]

    class_means = {
        exam_id: [
            _rounded(
                _average(
                    _average(in_sitting(index, exam_id)[pk].values())
                    for pk in roster
                    if in_sitting(index, exam_id).get(pk)
                )
            )
            for index in range(len(sittings))
        ]
        for exam_id, roster in rosters.items()
    }

    def paper_row(paper):
        exam = exams[paper.examination_id]
        roster = rosters[exam.id]

        def trend_of(student_id):
            return [
                in_sitting(index, exam.id).get(student_id, {}).get(paper.subject_id)
                for index in range(len(sittings))
            ]

        trends = {pk: trend_of(pk) for pk in roster}
        return {
            "examination": exam.id,
            "class_name": exam.school_class.name,
            "subject": paper.subject_id,
            "subject_name": paper.subject.name,
            "levels": _levels(exam.school_class.name),
            "trend": [
                _rounded(_average(value for value in values if value is not None))
                for values in zip(*trends.values(), strict=True)
            ]
            or [None] * len(sittings),
            "class_trend": class_means[exam.id],
            "students": sorted(
                (
                    {
                        "id": enrollment.id,
                        "name": _name(enrollment.student),
                        "photo": photo_url(request, enrollment.student),
                        "trend": [_rounded(value) for value in trends[pk]],
                        "grade": grades.get((exam.id, pk, paper.subject_id)),
                    }
                    for pk, enrollment in roster.items()
                ),
                key=lambda row: row["name"].casefold(),
            ),
        }

    return {
        "examination": examination.id,
        "current": here,
        "sittings": [
            {"title": row[0].title.strip(), "term_label": _term(row[0])} for row in sittings
        ],
        "papers": [paper_row(paper) for paper in papers],
    }


class TeacherAnalyticsView(APIView):
    """?examination= any one of the exams, for example the one of Grade 5."""

    def get(self, request):
        if request.user.role != "TEACHER":
            return Response({"detail": "This is for teachers."}, status=403)
        exam_id = request.query_params.get("examination", "")
        if not exam_id.isdecimal():
            return Response({"detail": "Choose a valid examination."}, status=400)
        examination = get_object_or_404(
            Examination.objects.select_related("term__academic_year"), pk=exam_id
        )
        data = teacher_analytics(examination, request)
        if data is None:
            return Response({"detail": "You have no released results here."}, status=403)
        return Response(data)
