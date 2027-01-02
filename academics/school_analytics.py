"""How the whole school did in one examination, for the admin.

The server keeps one Examination for every class. The ones with the same title and
term belong together, and here they are a "sitting".
"""

from collections import defaultdict

from django.db.models import Exists, OuterRef
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from .examination_views import _name, grade_for_percentage, term_attendance
from .models import Enrollment, Examination, ExaminationMark, ExaminationSubject

LEVELS = ["BE", "AE", "ME", "EE"]
# The chart goes back to last year when this year has fewer exams than this
FEWEST_IN_CHART = 6
SUPPORTED_STUDENTS = 5
ATTENDANCE_GROUPS = [
    ("95% or more", 95),
    ("90 to 94%", 90),
    ("85 to 89%", 85),
    ("Below 85%", 0),
]


def _average(values):
    values = list(values)
    return sum(values) / len(values) if values else None


def _rounded(value):
    return None if value is None else round(value, 2)


def _level(class_name, percentage):
    """ "EE1" and "EE2" are both "EE"."""
    if percentage is None:
        return None
    grade, _ = grade_for_percentage(class_name, round(percentage, 6))
    return grade[:2] if grade else None


def _count_levels(levels):
    levels = list(levels)
    return {level: levels.count(level) for level in LEVELS}


def _key(examination):
    return examination.term_id, examination.title.strip()


def _sittings(examination):
    """The sittings for the chart, oldest first, and where this one is in the list."""
    marks = ExaminationMark.objects.filter(examination_subject__examination=OuterRef("pk"))
    exams = (
        Examination.objects.filter(
            term__academic_year__year__lte=examination.term.academic_year.year
        )
        .annotate(has_marks=Exists(marks))
        .select_related("term__academic_year", "school_class__class_teacher")
        .order_by("term__start_date", "created_at", "pk")
    )
    sittings = {}
    for exam in exams:
        is_this = _key(exam) == _key(examination)
        if is_this or (exam.released_at and exam.has_marks):
            sittings.setdefault(_key(exam), []).append(exam)
    sittings = list(sittings.values())
    here = next(
        index for index, exams in enumerate(sittings) if _key(exams[0]) == _key(examination)
    )
    year = examination.term.academic_year_id
    first = next(
        index for index, exams in enumerate(sittings) if exams[0].term.academic_year_id == year
    )
    first = max(0, min(first, len(sittings) - FEWEST_IN_CHART))
    # The one before is always there, to compare with
    first = max(0, min(first, here - 1))
    return sittings[first:], here - first


def school_analytics(examination, photo_url):
    sittings, here = _sittings(examination)
    exams = sorted(sittings[here], key=lambda exam: _natural(exam.school_class.name))
    position = {exam.id: index for index, row in enumerate(sittings) for exam in row}
    class_names = {exam.id: exam.school_class.name for row in sittings for exam in row}

    # Percentages by subject: of each student in each sitting, and in each exam of this one
    by_student = [defaultdict(dict) for _ in sittings]
    by_exam = defaultdict(lambda: defaultdict(dict))
    exam_of = [{} for _ in sittings]
    rows = ExaminationMark.objects.filter(
        examination_subject__examination__in=position
    ).values_list(
        "examination_subject__examination_id",
        "examination_subject__subject_id",
        "enrollment_id",
        "enrollment__student_id",
        "score",
        "examination_subject__max_score",
    )
    for exam_id, subject_id, enrollment_id, student_id, score, max_score in rows.order_by():
        index = position[exam_id]
        percentage = float(score / max_score * 100)
        by_student[index][student_id][subject_id] = percentage
        exam_of[index][student_id] = exam_id
        if index == here:
            by_exam[exam_id][enrollment_id][subject_id] = percentage
    before = by_student[here - 1] if here else {}

    papers = defaultdict(dict)
    subjects = {}
    for paper in ExaminationSubject.objects.filter(examination__in=exams).select_related(
        "subject", "teacher"
    ):
        papers[paper.examination_id][paper.subject_id] = paper
        subjects[paper.subject_id] = paper.subject.name

    # Everyone in a class, and who sat the exam there and has left it since
    enrollments = {}
    rosters = defaultdict(list)
    class_exam = {exam.school_class_id: exam.id for exam in exams}
    sat_ids = [pk for marks in by_exam.values() for pk in marks]
    for enrollment in Enrollment.objects.filter(
        school_class__in=class_exam, academic_year=examination.term.academic_year
    ).select_related("student"):
        enrollments[enrollment.id] = enrollment
        rosters[class_exam[enrollment.school_class_id]].append(enrollment)
    missing = set(sat_ids) - set(enrollments)
    enrollments |= {
        row.id: row
        for row in Enrollment.objects.filter(pk__in=missing).select_related("student")
    }
    for exam_id, marks in by_exam.items():
        known = {enrollment.id for enrollment in rosters[exam_id]}
        rosters[exam_id] += [enrollments[pk] for pk in marks if pk not in known]

    attendance = term_attendance(list(enrollments), examination.term)

    def student_row(enrollment, mean, class_name, exam_id, change=None):
        student = enrollment.student
        return {
            "id": enrollment.id,
            "name": _name(student),
            "photo": photo_url(student),
            "class_name": class_name,
            "examination": exam_id,
            "mean": _rounded(mean),
            "change": _rounded(change),
        }

    classes = []
    weakest = []
    everyone = []  # (enrollment, marks, mean) of who sat it
    for exam in exams:
        class_name = exam.school_class.name
        roster = rosters[exam.id]
        students = [enrollment.student_id for enrollment in roster]
        marks = by_exam[exam.id]
        means = {pk: _average(scores.values()) for pk, scores in marks.items()}

        def earlier(subject_id, index):
            # These students then, also when they were in another class
            return _average(
                by_student[index][student][subject_id]
                for student in students
                if subject_id in by_student[index].get(student, {})
            )

        areas = []
        for subject_id, paper in papers[exam.id].items():
            scores = [row[subject_id] for row in marks.values() if subject_id in row]
            trend = [
                _average(scores) if index == here else earlier(subject_id, index)
                for index in range(len(sittings))
            ]
            areas.append(
                {
                    "subject": subject_id,
                    "teacher": _name(paper.teacher),
                    "mean": _rounded(trend[here]),
                    "previous": _rounded(trend[here - 1]) if here else None,
                    "level": _level(class_name, trend[here]),
                    "levels": _count_levels(_level(class_name, score) for score in scores),
                    "trend": [_rounded(value) for value in trend],
                }
            )

        moves = {"up": 0, "same": 0, "down": 0}
        levels = []
        for pk, mean in means.items():
            enrollment = enrollments[pk]
            level = _level(class_name, mean)
            levels.append(level)
            everyone.append((enrollment, marks[pk], mean))
            old = before.get(enrollment.student_id, {})
            # Only subjects sat both times, so a missed paper doesn't skew it
            change = _average(marks[pk][key] - old[key] for key in marks[pk] if key in old)
            if old and level:
                old_exam = exam_of[here - 1][enrollment.student_id]
                old_level = _level(class_names[old_exam], _average(old.values()))
                step = LEVELS.index(level) - LEVELS.index(old_level)
                moves["up" if step > 0 else "down" if step < 0 else "same"] += 1
            if level in ("BE", "AE"):
                weakest.append(student_row(enrollment, mean, class_name, exam.id, change))

        here_days = [attendance[row.id] for row in roster if row.id in attendance]
        best = max(
            means, key=lambda pk: (means[pk], _name(enrollments[pk].student)), default=None
        )
        teacher = exam.school_class.class_teacher
        classes.append(
            {
                "examination": exam.id,
                "name": class_name,
                "teacher": _name(teacher) if teacher else "",
                "student_count": len(roster),
                "sat": len(marks),
                "mean": _rounded(_average(means.values())),
                "previous": _rounded(
                    _average(
                        _average(before[student].values())
                        for student in students
                        if before.get(student)
                    )
                ),
                "attendance": _rounded(_average(here_days)),
                "levels": _count_levels(levels),
                "moves": moves if sum(moves.values()) else None,
                "areas": areas,
                "top": (
                    student_row(enrollments[best], means[best], class_name, exam.id)
                    if best
                    else None
                ),
            }
        )

    def subject_mean(index, subject_id):
        return _rounded(
            _average(row[subject_id] for row in by_student[index].values() if subject_id in row)
        )

    def gender_mean(subject_id, gender):
        return _rounded(
            _average(
                scores[subject_id]
                for enrollment, scores, _ in everyone
                if subject_id in scores and enrollment.student.gender == gender
            )
        )

    attendance_groups = []
    highest = 101
    for label, lowest in ATTENDANCE_GROUPS:
        means = [
            mean
            for enrollment, _, mean in everyone
            if lowest <= attendance.get(enrollment.id, -1) < highest
        ]
        attendance_groups.append(
            {"label": label, "students": len(means), "mean": _rounded(_average(means))}
        )
        highest = lowest

    def school_mean(index):
        return _rounded(_average(_average(row.values()) for row in by_student[index].values()))

    ordered = sorted(subjects.items(), key=lambda item: item[1])
    return {
        "examination": examination.id,
        "title": examination.title.strip(),
        "term_label": _term(examination),
        "current": here,
        "sittings": [
            {
                "title": row[0].title.strip(),
                "term_label": _term(row[0]),
                "mean": school_mean(index),
            }
            for index, row in enumerate(sittings)
        ],
        "student_count": sum(len(roster) for roster in rosters.values()),
        "sat": len(everyone),
        "levels": {
            level: sum(row["levels"][level] for row in classes) for level in LEVELS
        },
        "subjects": [
            {
                "id": pk,
                "name": name,
                "mean": subject_mean(here, pk),
                "previous": subject_mean(here - 1, pk) if here else None,
            }
            for pk, name in ordered
        ],
        "classes": classes,
        "support": sorted(weakest, key=lambda row: (row["mean"], row["name"]))[
            :SUPPORTED_STUDENTS
        ],
        "attendance": attendance_groups,
        "gender": [
            {
                "subject": name,
                "girls": gender_mean(pk, "FEMALE"),
                "boys": gender_mean(pk, "MALE"),
            }
            for pk, name in ordered
        ],
    }


def _natural(name):
    """ "Grade 10" comes after "Grade 9"."""
    digits = "".join(character for character in name if character.isdigit())
    return int(digits or 0), name


def _term(examination):
    term = examination.term
    return f"{term.get_name_display()} {term.academic_year.year}"


class SchoolAnalyticsView(APIView):
    """?examination= any one of the exams, for example the one of Grade 5."""

    def get(self, request):
        if request.user.role != "ADMIN":
            return Response({"detail": "This is for the school office."}, status=403)
        exam_id = request.query_params.get("examination", "")
        if not exam_id.isdecimal():
            return Response({"detail": "Choose a valid examination."}, status=400)
        examination = get_object_or_404(
            Examination.objects.select_related("term__academic_year"), pk=exam_id
        )

        def photo_url(student):
            return request.build_absolute_uri(student.photo.url) if student.photo else None

        return Response(school_analytics(examination, photo_url))
