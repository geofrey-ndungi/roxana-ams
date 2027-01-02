import re
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Attendance,
    Enrollment,
    Examination,
    ExaminationAbsence,
    ExaminationMark,
    ExaminationSubject,
    Lesson,
    SchoolClass,
    Subject,
    Term,
)


def _level_bands(school_class_name):
    """(lowest percentage, grade, points) for each level, highest first."""
    match = re.search(r"\bgrade\s*([4-9])\b", school_class_name, re.IGNORECASE)
    if not match:
        return []

    grade = int(match.group(1))
    return (
        [
            (80, "EE", 4),
            (65, "ME", 3),
            (50, "AE", 2),
            (0, "BE", 1),
        ]
        if grade <= 6
        else [
            (90, "EE1", 8),
            (75, "EE2", 7),
            (58, "ME1", 6),
            (41, "ME2", 5),
            (31, "AE1", 4),
            (21, "AE2", 3),
            (11, "BE1", 2),
            (0, "BE2", 1),
        ]
    )


def grade_for_percentage(school_class_name, percentage):
    bands = _level_bands(school_class_name)
    if not bands:
        return None, None
    for minimum, label, points in bands:
        if percentage >= minimum:
            return label, points
    return bands[-1][1], bands[-1][2]


def _levels(school_class_name):
    return [
        {"grade": grade, "minimum": minimum, "points": points}
        for minimum, grade, points in _level_bands(school_class_name)
    ]


def _name(user):
    return user.get_full_name() or user.username


def _done(exam_subject, examination):
    """How many students of the class have a mark or were absent."""
    in_class = {
        "enrollment__school_class": examination.school_class_id,
        "enrollment__academic_year": examination.term.academic_year_id,
    }
    return (
        exam_subject.marks.filter(**in_class).count()
        + exam_subject.absences.filter(**in_class).count()
    )


def _exam_data(examination, user):
    # One query for all of them: the list has this for every exam of the school
    papers = list(
        examination.exam_subjects.select_related("subject", "teacher")
        .annotate(mark_count=Count("marks"))
        .order_by("subject__name")  # counting drops the usual order
    )
    subjects = papers
    if user.role == "TEACHER":
        subjects = [paper for paper in papers if paper.teacher_id == user.id]

    data = {
        "id": examination.id,
        "title": examination.title,
        "term": examination.term_id,
        "term_label": (
            f"{examination.term.get_name_display()} "
            f"{examination.term.academic_year.year}"
        ),
        "school_class": examination.school_class_id,
        "class_name": examination.school_class.name,
        "student_count": examination.school_class.enrollments.filter(
            academic_year=examination.term.academic_year
        ).count(),
        "created_at": examination.created_at,
        "released_at": examination.released_at,
        "subjects": [
            {
                "id": item.id,
                "subject": item.subject_id,
                "subject_name": item.subject.name,
                "teacher": item.teacher_id,
                "teacher_name": _name(item.teacher),
                "max_score": str(item.max_score),
                "submitted": item.submitted_at is not None,
                "student_count": item.mark_count,
                **({"done": _done(item, examination)} if user.role == "TEACHER" else {}),
            }
            for item in subjects
        ],
    }
    if user.role != "STUDENT":
        data["submitted_count"] = sum(paper.submitted_at is not None for paper in papers)
        data["subject_count"] = len(papers)
        data["include_rankings"] = examination.include_rankings
    return data


def _validated_exam_classes(raw_class_ids):
    if not isinstance(raw_class_ids, list) or not raw_class_ids:
        return None, "Select at least one class."
    if any(
        isinstance(class_id, bool)
        or not (
            isinstance(class_id, int)
            or isinstance(class_id, str)
            and class_id.isdecimal()
        )
        for class_id in raw_class_ids
    ):
        return None, "Choose valid classes."

    class_ids = [int(class_id) for class_id in raw_class_ids]
    if len(set(class_ids)) != len(class_ids):
        return None, "Select each class only once."

    classes_by_id = {
        school_class.id: school_class
        for school_class in SchoolClass.objects.filter(pk__in=class_ids)
    }
    if len(classes_by_id) != len(class_ids):
        return None, "Choose valid classes."

    school_classes = [classes_by_id[class_id] for class_id in class_ids]
    if any(
        not re.search(r"\bgrade\s*[4-9]\b", school_class.name, re.IGNORECASE)
        for school_class in school_classes
    ):
        return None, "Examinations are currently available for Grades 4 to 9."
    return school_classes, None


def _subject_teachers_for_class(term, school_class):
    assignments = Lesson.objects.filter(term=term, school_class=school_class).values_list(
        "subject_id", "teacher_id"
    ).distinct()
    teachers_by_subject = defaultdict(set)
    for subject_id, teacher_id in assignments:
        teachers_by_subject[subject_id].add(teacher_id)
    if not teachers_by_subject:
        return None, (
            f"Add {school_class.name}'s subject and teacher assignments to the "
            "timetable before creating an examination."
        )
    if any(len(teachers) != 1 for teachers in teachers_by_subject.values()):
        return None, (
            f"Each subject in {school_class.name} must have exactly one assigned "
            "teacher in the timetable before an examination can be created."
        )
    return teachers_by_subject, None


def _create_exam_subjects(examination, teachers_by_subject):
    return ExaminationSubject.objects.bulk_create(
        [
            ExaminationSubject(
                examination=examination,
                subject_id=subject_id,
                teacher_id=next(iter(teachers)),
            )
            for subject_id, teachers in teachers_by_subject.items()
        ]
    )


class ExaminationListCreateView(APIView):
    def get(self, request):
        user = request.user
        examinations = Examination.objects.select_related(
            "term__academic_year", "school_class"
        )

        # For the Report cards page: only the class they are the class teacher of
        for_report_cards = request.query_params.get("report_cards") == "true"
        if user.role == "TEACHER" and for_report_cards:
            examinations = examinations.filter(school_class__class_teacher=user)
        elif user.role == "TEACHER":
            examinations = examinations.filter(
                Q(exam_subjects__teacher=user)
                | Q(school_class__class_teacher=user)
            ).distinct()
        elif user.role == "STUDENT":
            # Their class's exams, and any they sat before moving to another class
            examinations = examinations.filter(
                Q(
                    school_class__enrollments__student=user,
                    school_class__enrollments__academic_year=F("term__academic_year"),
                )
                | Q(exam_subjects__marks__enrollment__student=user),
                released_at__isnull=False,
            ).distinct()
        elif user.role != "ADMIN":
            return Response({"detail": "You can't view examinations."}, status=403)

        term_id = request.query_params.get("term")
        class_id = request.query_params.get("school_class")
        if term_id:
            if not term_id.isdigit():
                return Response({"detail": "Choose a valid term."}, status=400)
            examinations = examinations.filter(term_id=term_id)
        if class_id:
            if not class_id.isdigit():
                return Response({"detail": "Choose a valid class."}, status=400)
            examinations = examinations.filter(school_class_id=class_id)

        return Response([_exam_data(exam, user) for exam in examinations])

    def post(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can create examinations."},
                status=403,
            )

        raw_title = request.data.get("title", "")
        if not isinstance(raw_title, str):
            return Response(
                {"detail": "Enter an examination title (up to 100 characters)."},
                status=400,
            )
        title = raw_title.strip()
        if not title or len(title) > 100:
            return Response(
                {"detail": "Enter an examination title (up to 100 characters)."},
                status=400,
            )

        try:
            term = Term.objects.select_related("academic_year").get(
                pk=request.data.get("term")
            )
        except (Term.DoesNotExist, ValueError, TypeError):
            return Response(
                {"detail": "Choose a valid term."}, status=400
            )

        multiple_class_request = "school_classes" in request.data
        raw_class_ids = (
            request.data.get("school_classes")
            if multiple_class_request
            else [request.data.get("school_class")]
        )
        school_classes, class_error = _validated_exam_classes(raw_class_ids)
        if class_error:
            return Response({"detail": class_error}, status=400)

        assignments_by_class = []
        for school_class in school_classes:
            teachers_by_subject, assignment_error = _subject_teachers_for_class(
                term, school_class
            )
            if assignment_error:
                return Response({"detail": assignment_error}, status=400)
            assignments_by_class.append(teachers_by_subject)

        duplicate_classes = list(
            Examination.objects.filter(
                title=title, term=term, school_class__in=school_classes
            ).values_list("school_class__name", flat=True)
        )
        if duplicate_classes:
            return Response(
                {
                    "detail": (
                        f"An examination with that title already exists for "
                        f"{', '.join(duplicate_classes)} in this term."
                    )
                },
                status=400,
            )

        created_examinations = []
        try:
            with transaction.atomic():
                for school_class, teachers_by_subject in zip(
                    school_classes, assignments_by_class
                ):
                    examination = Examination.objects.create(
                        title=title,
                        term=term,
                        school_class=school_class,
                        created_by=request.user,
                    )
                    _create_exam_subjects(examination, teachers_by_subject)
                    created_examinations.append(examination)
        except IntegrityError:
            return Response(
                {
                    "detail": (
                        "An examination with that title already exists for one or "
                        "more selected classes in this term."
                        if multiple_class_request
                        else "An examination with that title already exists for this class and term."
                    )
                },
                status=400,
            )

        examination_data = [
            _exam_data(examination, request.user)
            for examination in created_examinations
        ]
        return Response(
            examination_data if multiple_class_request else examination_data[0],
            status=status.HTTP_201_CREATED,
        )


class ExaminationDetailView(APIView):
    def patch(self, request, pk):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can edit examinations."},
                status=403,
            )

        exam = get_object_or_404(Examination.objects.select_related("term"), pk=pk)
        current_exams = list(
            Examination.objects.filter(title=exam.title, term_id=exam.term_id)
            .select_related("term", "school_class")
            .order_by("school_class__name")
        )
        current_exam_ids = [current_exam.id for current_exam in current_exams]

        raw_title = request.data.get("title", "")
        if not isinstance(raw_title, str):
            return Response(
                {"detail": "Enter an examination title (up to 100 characters)."},
                status=400,
            )
        title = raw_title.strip()
        if not title or len(title) > 100:
            return Response(
                {"detail": "Enter an examination title (up to 100 characters)."},
                status=400,
            )

        try:
            term = Term.objects.select_related("academic_year").get(
                pk=request.data.get("term")
            )
        except (Term.DoesNotExist, ValueError, TypeError):
            return Response({"detail": "Choose a valid term."}, status=400)

        school_classes, class_error = _validated_exam_classes(
            request.data.get("school_classes")
        )
        if class_error:
            return Response({"detail": class_error}, status=400)

        term_changed = term.id != exam.term_id
        if term_changed and ExaminationMark.objects.filter(
            examination_subject__examination_id__in=current_exam_ids
        ).exists():
            return Response(
                {
                    "detail": (
                        "The term can't be changed after marks have been entered. "
                        "Create a new examination instead."
                    )
                },
                status=400,
            )

        existing_by_class = {
            current_exam.school_class_id: current_exam
            for current_exam in current_exams
        }
        added_classes = [
            school_class
            for school_class in school_classes
            if term_changed or school_class.id not in existing_by_class
        ]
        assignments_by_class = {}
        for school_class in added_classes:
            assignments, assignment_error = _subject_teachers_for_class(
                term, school_class
            )
            if assignment_error:
                return Response({"detail": assignment_error}, status=400)
            assignments_by_class[school_class.id] = assignments

        duplicate_exists = Examination.objects.filter(
            title=title, term=term, school_class__in=school_classes
        ).exclude(pk__in=current_exam_ids).exists()
        if duplicate_exists:
            return Response(
                {
                    "detail": (
                        "An examination with that title already exists for one or "
                        "more selected classes in this term."
                    )
                },
                status=400,
            )

        selected_class_ids = {school_class.id for school_class in school_classes}
        updated_examinations = []
        try:
            with transaction.atomic():
                for current_exam in current_exams:
                    if current_exam.school_class_id not in selected_class_ids:
                        current_exam.delete()

                for school_class in school_classes:
                    current_exam = existing_by_class.get(school_class.id)
                    if current_exam is None:
                        current_exam = Examination.objects.create(
                            title=title,
                            term=term,
                            school_class=school_class,
                            created_by=request.user,
                        )
                        _create_exam_subjects(
                            current_exam, assignments_by_class[school_class.id]
                        )
                    else:
                        current_exam.title = title
                        current_exam.term = term
                        if term_changed:
                            current_exam.exam_subjects.all().delete()
                            _create_exam_subjects(
                                current_exam, assignments_by_class[school_class.id]
                            )
                            current_exam.released_at = None
                        current_exam.save(
                            update_fields=["title", "term", "released_at"]
                        )
                    updated_examinations.append(current_exam)
        except IntegrityError:
            return Response(
                {
                    "detail": (
                        "An examination with that title already exists for one or "
                        "more selected classes in this term."
                    )
                },
                status=400,
            )

        return Response(
            [
                _exam_data(updated_exam, request.user)
                for updated_exam in updated_examinations
            ],
            status=status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can delete examinations."},
                status=403,
            )

        exam = get_object_or_404(Examination.objects.only("title", "term_id"), pk=pk)
        Examination.objects.filter(title=exam.title, term_id=exam.term_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ExaminationReleaseView(APIView):
    def post(self, request, pk):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only administrators can release results."}, status=403
            )

        include_rankings = request.data.get("include_rankings", False)
        if not isinstance(include_rankings, bool):
            return Response(
                {"detail": "Include rankings must be true or false."}, status=400
            )

        with transaction.atomic():
            examination = get_object_or_404(
                Examination.objects.select_for_update()
                .select_related("term__academic_year", "school_class"),
                pk=pk,
            )
            if examination.released_at:
                return Response(
                    {"detail": "This examination's results have already been released."},
                    status=400,
                )

            exam_subjects = examination.exam_subjects.all()
            missing = exam_subjects.filter(submitted_at__isnull=True)
            if not exam_subjects.exists() or missing.exists():
                return Response(
                    {
                        "detail": (
                            "Add subject assignments and collect every teacher's "
                            "marks before releasing results."
                        ),
                        "pending_subjects": [
                            {
                                "subject": row.subject.name,
                                "teacher": _name(row.teacher),
                            }
                            for row in missing.select_related("subject", "teacher")
                        ],
                    },
                    status=400,
                )

            examination.include_rankings = include_rankings
            examination.released_at = timezone.now()
            examination.save(update_fields=["include_rankings", "released_at"])
        return Response(_exam_data(examination, request.user))


class ExaminationSubjectListView(APIView):
    def get(self, request):
        if request.user.role not in ("ADMIN", "TEACHER"):
            return Response({"detail": "You can't view mark-entry assignments."}, status=403)

        subjects = ExaminationSubject.objects.select_related(
            "examination__term__academic_year",
            "examination__school_class",
            "subject",
            "teacher",
        )
        if request.user.role == "TEACHER":
            subjects = subjects.filter(teacher=request.user)

        exam_id = request.query_params.get("examination")
        if exam_id:
            if not exam_id.isdigit():
                return Response({"detail": "Choose a valid examination."}, status=400)
            subjects = subjects.filter(examination_id=exam_id)

        return Response(
            [
                {
                    "id": row.id,
                    "examination": row.examination_id,
                    "examination_title": row.examination.title,
                    "class_name": row.examination.school_class.name,
                    "term_label": (
                        f"{row.examination.term.get_name_display()} "
                        f"{row.examination.term.academic_year.year}"
                    ),
                    "subject": row.subject_id,
                    "subject_name": row.subject.name,
                    "teacher": row.teacher_id,
                    "teacher_name": _name(row.teacher),
                    "max_score": str(row.max_score),
                    "submitted": row.submitted_at is not None,
                    "released": row.examination.released_at is not None,
                    "student_count": row.examination.school_class.enrollments.filter(
                        academic_year=row.examination.term.academic_year
                    ).count(),
                }
                for row in subjects
            ]
        )


def _subject_for_user(request, pk):
    queryset = ExaminationSubject.objects.select_related(
        "examination__school_class",
        "examination__term__academic_year",
        "subject",
        "teacher",
    )
    if request.user.role == "TEACHER":
        queryset = queryset.filter(teacher=request.user)
    elif request.user.role != "ADMIN":
        return None
    return queryset.filter(pk=pk).first()


def _roster(exam_subject, request):
    enrollments = (
        Enrollment.objects.filter(
            school_class=exam_subject.examination.school_class,
            academic_year=exam_subject.examination.term.academic_year,
        )
        .select_related("student")
        .order_by("student__last_name", "student__first_name", "student__username")
    )
    saved_marks = {
        mark.enrollment_id: mark
        for mark in ExaminationMark.objects.filter(examination_subject=exam_subject)
    }
    absent = set(exam_subject.absences.values_list("enrollment_id", flat=True))
    return [
        {
            "enrollment": enrollment.id,
            "student_id": enrollment.student_id,
            "student_name": _name(enrollment.student),
            "photo": (
                request.build_absolute_uri(enrollment.student.photo.url)
                if enrollment.student.photo
                else None
            ),
            "score": (
                str(saved_marks[enrollment.id].score)
                if enrollment.id in saved_marks
                else ""
            ),
            "absent": enrollment.id in absent,
        }
        for enrollment in enrollments
    ]


class ExaminationSubjectMarksView(APIView):
    def get(self, request, pk):
        exam_subject = _subject_for_user(request, pk)
        if exam_subject is None:
            return Response({"detail": "That subject assignment was not found."}, status=404)
        return Response(
            {
                "id": exam_subject.id,
                "subject_name": exam_subject.subject.name,
                "class_name": exam_subject.examination.school_class.name,
                "max_score": str(exam_subject.max_score),
                "submitted": exam_subject.submitted_at is not None,
                "released": exam_subject.examination.released_at is not None,
                "levels": _levels(exam_subject.examination.school_class.name),
                "students": _roster(exam_subject, request),
            }
        )

    def put(self, request, pk):
        """Saves the students in the list, and leaves the others as they are.
        {"score": ""} takes a mark away, {"absent": true} is for who missed the paper."""
        if request.user.role != "TEACHER":
            return Response({"detail": "Only assigned teachers can enter marks."}, status=403)
        exam_subject = _subject_for_user(request, pk)
        if exam_subject is None:
            return Response({"detail": "That subject assignment was not found."}, status=404)

        marks = request.data.get("marks")
        if not isinstance(marks, list):
            return Response({"detail": "Marks must be provided as a list."}, status=400)

        validated = []
        seen = set()
        with transaction.atomic():
            examination = Examination.objects.select_for_update().get(
                pk=exam_subject.examination_id
            )
            exam_subject = ExaminationSubject.objects.get(pk=pk)
            if examination.released_at:
                return Response({"detail": "Released marks can no longer be changed."}, status=400)
            if exam_subject.submitted_at:
                return Response({"detail": "Submitted marks can no longer be changed."}, status=400)

            valid_enrollments = set(
                Enrollment.objects.filter(
                    school_class=examination.school_class,
                    academic_year=examination.term.academic_year,
                ).values_list("id", flat=True)
            )
            for row in marks:
                if not isinstance(row, dict):
                    return Response({"detail": "Each mark needs a student and score."}, status=400)
                enrollment_id = row.get("enrollment")
                is_absent = row.get("absent") is True
                try:
                    enrollment_id = int(enrollment_id)
                    score = (
                        None
                        if is_absent or row.get("score") == ""
                        else Decimal(str(row.get("score")))
                    )
                except (TypeError, ValueError, InvalidOperation):
                    return Response({"detail": "Enter a valid numeric mark for each student."}, status=400)
                if enrollment_id not in valid_enrollments or enrollment_id in seen:
                    return Response({"detail": "A student was duplicated or is not in this class."}, status=400)
                if score is not None and (
                    not score.is_finite() or score < 0 or score > exam_subject.max_score
                ):
                    return Response(
                        {"detail": f"Marks must be between 0 and {exam_subject.max_score}."},
                        status=400,
                    )
                seen.add(enrollment_id)
                validated.append((enrollment_id, score, is_absent))

            for enrollment_id, score, is_absent in validated:
                paper = {
                    "examination_subject": exam_subject,
                    "enrollment_id": enrollment_id,
                }
                if score is None:
                    ExaminationMark.objects.filter(**paper).delete()
                else:
                    ExaminationMark.objects.update_or_create(**paper, defaults={"score": score})
                if is_absent:
                    ExaminationAbsence.objects.get_or_create(**paper)
                else:
                    ExaminationAbsence.objects.filter(**paper).delete()
        return Response({"saved": len(validated)})


class ExaminationSubjectSubmitView(APIView):
    """{"allow_missing": true} also submits when some students have no mark."""

    def post(self, request, pk):
        if request.user.role != "TEACHER":
            return Response({"detail": "Only the assigned teacher can submit marks."}, status=403)
        exam_subject = _subject_for_user(request, pk)
        if exam_subject is None:
            return Response({"detail": "That subject assignment was not found."}, status=404)
        with transaction.atomic():
            examination = Examination.objects.select_for_update().get(
                pk=exam_subject.examination_id
            )
            exam_subject = ExaminationSubject.objects.get(pk=pk)
            if examination.released_at:
                return Response({"detail": "Results have already been released."}, status=400)
            if exam_subject.submitted_at:
                return Response({"detail": "These marks have already been submitted."}, status=400)

            expected = set(
                Enrollment.objects.filter(
                    school_class=examination.school_class,
                    academic_year=examination.term.academic_year,
                ).values_list("id", flat=True)
            )
            submitted = expected & {
                *exam_subject.marks.values_list("enrollment_id", flat=True),
                *exam_subject.absences.values_list("enrollment_id", flat=True),
            }
            if not expected:
                return Response({"detail": "There are no enrolled students in this class."}, status=400)
            if not submitted:
                return Response({"detail": "Enter a mark first."}, status=400)
            if submitted != expected and request.data.get("allow_missing") is not True:
                return Response(
                    {
                        "detail": "Enter a mark for every student before submitting.",
                        "entered": len(submitted),
                        "required": len(expected),
                    },
                    status=400,
                )

            exam_subject.submitted_at = timezone.now()
            exam_subject.save(update_fields=["submitted_at"])
        return Response({"submitted": True, "submitted_at": exam_subject.submitted_at})


class ExaminationSubjectReopenView(APIView):
    """Takes submitted marks back to change them, until the results are released."""

    def post(self, request, pk):
        if request.user.role != "TEACHER":
            return Response({"detail": "Only the assigned teacher can change marks."}, status=403)
        exam_subject = _subject_for_user(request, pk)
        if exam_subject is None:
            return Response({"detail": "That subject assignment was not found."}, status=404)
        with transaction.atomic():
            # The same lock as the release, so it can't happen in between
            examination = Examination.objects.select_for_update().get(
                pk=exam_subject.examination_id
            )
            if examination.released_at:
                return Response(
                    {"detail": "Released marks can no longer be changed."}, status=400
                )
            exam_subject.submitted_at = None
            exam_subject.save(update_fields=["submitted_at"])
        return Response({"submitted": False})


def term_attendance(enrollments, term):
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


def _ranked(values):
    ordered = sorted(values, key=lambda row: (-row["percentage"], row["student_name"].casefold()))
    previous_percentage = None
    rank = 0
    for position, row in enumerate(ordered, start=1):
        if row["percentage"] != previous_percentage:
            rank = position
            previous_percentage = row["percentage"]
        row["rank"] = rank
    return ordered


def _student_exam_history(student):
    marks = list(
        ExaminationMark.objects.filter(
            enrollment__student=student,
            examination_subject__examination__released_at__isnull=False,
        )
        .select_related(
            "examination_subject__examination__term__academic_year",
            "examination_subject__examination__school_class",
            "examination_subject__subject",
            "examination_subject__teacher",
        )
        .order_by(
            "examination_subject__examination__term__start_date",
            "examination_subject__examination__created_at",
        )
    )
    history_by_exam = {}
    for mark in marks:
        exam_subject = mark.examination_subject
        examination = exam_subject.examination
        record = history_by_exam.setdefault(
            examination.id,
            {
                "id": examination.id,
                "enrollment": mark.enrollment_id,
                "title": examination.title,
                "term_label": (
                    f"{examination.term.get_name_display()} "
                    f"{examination.term.academic_year.year}"
                ),
                "class_name": examination.school_class.name,
                "date": examination.term.start_date.isoformat(),
                "_sort_key": (
                    examination.term.start_date,
                    examination.created_at,
                ),
                "subjects": [],
            },
        )
        percentage = (
            mark.score / exam_subject.max_score * 100
        ).quantize(Decimal("0.01"))
        grade, points = grade_for_percentage(
            examination.school_class.name, percentage
        )
        record["subjects"].append(
            {
                "subject": exam_subject.subject_id,
                "subject_name": exam_subject.subject.name,
                "student_percentage": str(percentage),
                "grade": grade,
                "points": points,
            }
        )

    if not history_by_exam:
        return []

    class_averages = defaultdict(dict)
    class_marks = (
        ExaminationMark.objects.filter(
            examination_subject__examination_id__in=history_by_exam
        )
        .values(
            "examination_subject__examination_id",
            "examination_subject__subject_id",
            "examination_subject__max_score",
        )
        .annotate(average_score=Avg("score"))
    )
    for row in class_marks:
        average_percentage = (
            row["average_score"]
            / row["examination_subject__max_score"]
            * 100
        ).quantize(Decimal("0.01"))
        class_averages[row["examination_subject__examination_id"]][
            row["examination_subject__subject_id"]
        ] = average_percentage

    history = []
    for record in sorted(
        history_by_exam.values(),
        key=lambda item: item["_sort_key"],
    ):
        exam_id = record["id"]
        for subject in record["subjects"]:
            subject["class_average_percentage"] = str(
                class_averages[exam_id][subject["subject"]]
            )
        student_percentages = [
            Decimal(subject["student_percentage"])
            for subject in record["subjects"]
        ]
        class_percentages = [
            Decimal(subject["class_average_percentage"])
            for subject in record["subjects"]
        ]
        record["student_average_percentage"] = str(
            (sum(student_percentages) / len(student_percentages)).quantize(
                Decimal("0.01")
            )
        )
        record["class_average_percentage"] = str(
            (sum(class_percentages) / len(class_percentages)).quantize(
                Decimal("0.01")
            )
        )
        record.pop("_sort_key")
        history.append(record)
    return history


def student_exam_results(student):
    """The mean and level of each released exam a student sat, newest first."""
    results = []
    for exam in reversed(_student_exam_history(student)):
        mean = Decimal(exam["student_average_percentage"])
        level, _ = grade_for_percentage(exam["class_name"], mean)
        results.append(
            {
                "id": exam["id"],
                "enrollment": exam["enrollment"],
                "title": exam["title"],
                "term_label": exam["term_label"],
                "mean": float(mean),
                "level": level,
            }
        )
    return results


class ExaminationResultsView(APIView):
    def get(self, request):
        exam_id = request.query_params.get("examination")
        if not exam_id:
            return Response({"detail": "Choose an examination."}, status=400)
        if not exam_id.isdigit():
            return Response({"detail": "Choose a valid examination."}, status=400)

        examination = get_object_or_404(
            Examination.objects.select_related(
                "school_class", "term__academic_year"
            ).prefetch_related("exam_subjects__subject", "exam_subjects__teacher"),
            pk=exam_id,
        )
        user = request.user
        if user.role not in ("ADMIN", "TEACHER", "STUDENT"):
            return Response({"detail": "You can't view examination results."}, status=403)
        if user.role != "ADMIN" and examination.released_at is None:
            return Response({"detail": "Results have not been released."}, status=403)

        enrollment = None
        if user.role == "STUDENT":
            # One enrollment a year, and its class may have changed since the exam
            enrollment = Enrollment.objects.filter(
                student=user, academic_year=examination.term.academic_year
            ).first()
            if enrollment is None or (
                enrollment.school_class_id != examination.school_class_id
                and not enrollment.examination_marks.filter(
                    examination_subject__examination=examination
                ).exists()
            ):
                return Response({"detail": "This examination is not for your class."}, status=403)

        teacher_assignments = ExaminationSubject.objects.none()
        if user.role == "TEACHER":
            teacher_assignments = ExaminationSubject.objects.filter(
                examination=examination, teacher=user
            )
            is_class_teacher = examination.school_class.class_teacher_id == user.id
            if not teacher_assignments.exists() and not is_class_teacher:
                return Response({"detail": "This examination is not assigned to you."}, status=403)

        marks = ExaminationMark.objects.filter(
            examination_subject__examination=examination
        ).select_related(
            "enrollment__student",
            "examination_subject__subject",
        )
        if user.role == "STUDENT":
            marks = marks.filter(enrollment=enrollment)
        elif user.role == "TEACHER":
            marks = marks.filter(examination_subject__in=teacher_assignments)

        subject_rankings = {}
        overall_rankings = []
        if examination.include_rankings:
            all_marks = list(
                ExaminationMark.objects.filter(
                    examination_subject__examination=examination
                ).select_related(
                    "enrollment__student",
                    "examination_subject__subject",
                    "examination_subject",
                )
            )
            by_subject = defaultdict(list)
            totals = defaultdict(list)
            enrollment_names = {}
            enrollment_student_ids = {}
            for mark in all_marks:
                enrollment_id = mark.enrollment_id
                percentage = (mark.score / mark.examination_subject.max_score * 100).quantize(
                    Decimal("0.01")
                )
                name = _name(mark.enrollment.student)
                enrollment_names[enrollment_id] = name
                enrollment_student_ids[enrollment_id] = mark.enrollment.student_id
                subject_id = mark.examination_subject.subject_id
                by_subject[subject_id].append(
                    {
                        "student_id": mark.enrollment.student_id,
                        "student_name": name,
                        "percentage": percentage,
                    }
                )
                totals[enrollment_id].append(percentage)
            for subject_id, values in by_subject.items():
                subject_rankings[subject_id] = _ranked(values)

            if len(all_marks) and examination.include_rankings:
                total_subjects = examination.exam_subjects.count()
                complete_rows = [
                    {
                        "enrollment_id": enrollment_id,
                        "student_id": enrollment_student_ids[enrollment_id],
                        "student_name": enrollment_names[enrollment_id],
                        "percentage": (sum(scores) / len(scores)).quantize(Decimal("0.01")),
                    }
                    for enrollment_id, scores in totals.items()
                    if len(scores) == total_subjects
                ]
                overall_rankings = _ranked(complete_rows)

        results = []
        for mark in marks:
            exam_subject = mark.examination_subject
            percentage = (mark.score / exam_subject.max_score * 100).quantize(
                Decimal("0.01")
            )
            grade, points = grade_for_percentage(
                examination.school_class.name, percentage
            )
            row = {
                "enrollment": mark.enrollment_id,
                "student_id": mark.enrollment.student_id,
                "student_name": _name(mark.enrollment.student),
                "admission_number": mark.enrollment.student.admission_number,
                "subject": exam_subject.subject_id,
                "subject_name": exam_subject.subject.name,
                "score": str(mark.score),
                "max_score": str(exam_subject.max_score),
                "percentage": str(percentage),
                "grade": grade,
                "points": points,
            }
            if user.role == "ADMIN":
                subject_rank = next(
                    (
                        item["rank"]
                        for item in subject_rankings.get(exam_subject.subject_id, [])
                        if item["student_id"] == mark.enrollment.student_id
                    ),
                    None,
                )
                overall_rank = next(
                    (
                        item["rank"]
                        for item in overall_rankings
                        if item["enrollment_id"] == mark.enrollment_id
                    ),
                    None,
                )
                if examination.include_rankings:
                    row["subject_rank"] = subject_rank
                    row["overall_rank"] = overall_rank
            elif user.role == "TEACHER" and examination.include_rankings:
                row["subject_rank"] = next(
                    (
                        item["rank"]
                        for item in subject_rankings.get(exam_subject.subject_id, [])
                        if item["student_id"] == mark.enrollment.student_id
                    ),
                    None,
                )
            results.append(row)

        response = {
            "examination": _exam_data(examination, user),
            "marks": results,
            "levels": _levels(examination.school_class.name),
        }
        if user.role in ("ADMIN", "STUDENT"):
            # What a report card has besides the marks
            sat = {row["enrollment"] for row in results}
            comments = dict(
                examination.report_comments.filter(enrollment__in=sat).values_list(
                    "enrollment_id", "text"
                )
            )
            attendance = term_attendance(sat, examination.term)
            class_teacher = examination.school_class.class_teacher
            response["class_teacher"] = _name(class_teacher) if class_teacher else ""
            response["report_cards"] = {
                pk: {"comment": comments.get(pk, ""), "attendance": attendance.get(pk)}
                for pk in sat
            }
        if user.role == "STUDENT":
            response["student_analytics"] = {
                "history": _student_exam_history(user),
            }
        if user.role != "STUDENT" and examination.include_rankings:
            visible_rankings = []
            if user.role == "ADMIN":
                allowed_subjects = set(subject_rankings)
                show_overall = True
            else:
                allowed_subjects = set(
                    teacher_assignments.values_list("subject_id", flat=True)
                )
                show_overall = examination.school_class.class_teacher_id == user.id

            for subject_id in allowed_subjects:
                subject = Subject.objects.get(pk=subject_id)
                visible_rankings.extend(
                    {
                        "type": "SUBJECT",
                        "subject": subject_id,
                        "subject_name": subject.name,
                        "student_id": row["student_id"],
                        "student_name": row["student_name"],
                        "rank": row["rank"],
                        "percentage": str(row["percentage"]),
                    }
                    for row in subject_rankings.get(subject_id, [])
                )
            if show_overall:
                visible_rankings.extend(
                    {
                        "type": "CLASS",
                        "student_id": row["student_id"],
                        "student_name": row["student_name"],
                        "rank": row["rank"],
                        "percentage": str(row["percentage"]),
                    }
                    for row in overall_rankings
                )
            response["rankings"] = visible_rankings

        return Response(response)


def _previous_percentages(examination, student_ids, subject_ids):
    """Each student's marks, by subject, in the last released exam they sat before this one."""
    marks = (
        ExaminationMark.objects.filter(
            Q(examination_subject__examination__term__start_date__lt=examination.term.start_date)
            | Q(
                examination_subject__examination__term__start_date=examination.term.start_date,
                examination_subject__examination__created_at__lt=examination.created_at,
            ),
            examination_subject__examination__released_at__isnull=False,
            examination_subject__subject__in=subject_ids,
            enrollment__student__in=student_ids,
        )
        .order_by(
            "-examination_subject__examination__term__start_date",
            "-examination_subject__examination__created_at",
        )
        .values_list(
            "enrollment__student_id",
            "examination_subject__examination_id",
            "examination_subject__subject_id",
            "score",
            "examination_subject__max_score",
        )
    )
    latest_exam = {}
    previous = defaultdict(dict)
    for student_id, exam_id, subject_id, score, max_score in marks:
        if latest_exam.setdefault(student_id, exam_id) == exam_id:
            previous[student_id][subject_id] = float(score / max_score * 100)
    return previous


def _student_year(examination, enrollment, subject_ids, with_unreleased=False):
    """A student's marks in this exam and every released one of its year, oldest first."""
    visible = Q(examination_subject__examination=examination) | Q(
        examination_subject__examination__released_at__isnull=False
    )
    marks = (
        ExaminationMark.objects.filter(
            Q() if with_unreleased else visible,
            enrollment__student=enrollment.student_id,
            enrollment__academic_year=examination.term.academic_year,
            examination_subject__subject__in=subject_ids,
        )
        .select_related(
            "examination_subject__examination__term__academic_year",
            "examination_subject__examination__school_class",
        )
        .order_by(
            "examination_subject__examination__term__start_date",
            "examination_subject__examination__created_at",
        )
    )
    exams = {}
    for mark in marks:
        exam = mark.examination_subject.examination
        row = exams.setdefault(
            exam.id,
            {
                "id": exam.id,
                "title": exam.title,
                "term_label": (
                    f"{exam.term.get_name_display()} {exam.term.academic_year.year}"
                ),
                "subjects": [],
                "marks": {},
                "grades": {},
            },
        )
        subject_id = mark.examination_subject.subject_id
        percentage = mark.score / mark.examination_subject.max_score * 100
        row["marks"][subject_id] = float(percentage)
        grade, _ = grade_for_percentage(exam.school_class.name, percentage)
        if grade:
            row["grades"][subject_id] = grade

    # The subjects each exam had, to tell a missed paper from one that wasn't set.
    papers = ExaminationSubject.objects.filter(
        examination__in=exams, subject__in=subject_ids
    ).values_list("examination_id", "subject_id")
    for exam_id, subject_id in papers:
        exams[exam_id]["subjects"].append(subject_id)

    # How the class did, in the same subjects
    by_student = defaultdict(lambda: defaultdict(dict))
    class_marks = ExaminationMark.objects.filter(
        examination_subject__examination__in=exams,
        examination_subject__subject__in=subject_ids,
    ).values_list(
        "examination_subject__examination_id",
        "enrollment_id",
        "examination_subject__subject_id",
        "score",
        "examination_subject__max_score",
    )
    for exam_id, enrollment_id, subject_id, score, max_score in class_marks:
        by_student[exam_id][enrollment_id][subject_id] = float(score / max_score * 100)

    for exam_id, row in exams.items():
        by_subject = defaultdict(list)
        means = []
        for class_scores in by_student[exam_id].values():
            means.append(sum(class_scores.values()) / len(class_scores))
            for subject_id, percentage in class_scores.items():
                by_subject[subject_id].append(percentage)
        row["class_mean"] = round(sum(means) / len(means), 2)
        row["class_marks"] = {
            key: round(sum(values) / len(values), 2) for key, values in by_subject.items()
        }
        scores = row["marks"].values()
        row["total"] = round(sum(scores), 2)
        row["mean"] = round(sum(scores) / len(scores), 2)
        row["marks"] = {key: round(value, 2) for key, value in row["marks"].items()}
    return list(exams.values())


class ExaminationAnalyticsView(APIView):
    def get(self, request):
        user = request.user
        if user.role not in ("ADMIN", "TEACHER"):
            return Response({"detail": "Exam analytics are for school staff."}, status=403)

        exam_id = request.query_params.get("examination")
        if not exam_id:
            return Response({"detail": "Choose an examination."}, status=400)
        if not exam_id.isdigit():
            return Response({"detail": "Choose a valid examination."}, status=400)
        examination = get_object_or_404(
            Examination.objects.select_related(
                "school_class", "term__academic_year"
            ),
            pk=exam_id,
        )
        if user.role == "TEACHER":
            if examination.released_at is None:
                return Response({"detail": "Results have not been released."}, status=403)
            assigned = ExaminationSubject.objects.filter(
                examination=examination, teacher=user
            )
            is_class_teacher = examination.school_class.class_teacher_id == user.id
            if not assigned.exists() and not is_class_teacher:
                return Response({"detail": "This examination is not assigned to you."}, status=403)
            if is_class_teacher:
                assigned = ExaminationSubject.objects.filter(examination=examination)
        else:
            assigned = ExaminationSubject.objects.filter(examination=examination)

        enrollment_id = request.query_params.get("student")
        if enrollment_id is not None:
            if not enrollment_id.isdigit():
                return Response({"detail": "Choose a valid student."}, status=400)
            enrollment = get_object_or_404(
                Enrollment.objects.filter(
                    Q(
                        school_class=examination.school_class,
                        academic_year=examination.term.academic_year,
                    )
                    | Q(examination_marks__examination_subject__examination=examination)
                ).distinct(),
                pk=enrollment_id,
            )
            subject_ids = list(assigned.values_list("subject_id", flat=True))
            return Response(
                {
                    "exams": _student_year(
                        examination,
                        enrollment,
                        subject_ids,
                        with_unreleased=user.role == "ADMIN",
                    )
                }
            )

        marks = ExaminationMark.objects.filter(
            examination_subject__in=assigned
        ).select_related("examination_subject__subject", "enrollment__student")

        # Everyone in the class is listed, including students with no marks yet.
        class_enrollments = examination.school_class.enrollments.filter(
            academic_year=examination.term.academic_year
        ).select_related("student")
        enrollments = {enrollment.id: enrollment for enrollment in class_enrollments}
        student_count = len(enrollments)

        percentages = []
        subject_names = {}
        by_subject = defaultdict(list)
        grades_by_subject = defaultdict(Counter)
        by_enrollment = defaultdict(dict)
        grades_by_enrollment = defaultdict(dict)
        points_by_enrollment = Counter()
        has_points = False
        for mark in marks:
            exact_percentage = (
                mark.score / mark.examination_subject.max_score * 100
            )
            percentage = float(exact_percentage)
            percentages.append(percentage)
            subject = mark.examination_subject.subject
            subject_names[subject.id] = subject.name
            by_subject[subject.id].append(percentage)
            enrollments.setdefault(mark.enrollment_id, mark.enrollment)
            by_enrollment[mark.enrollment_id][subject.id] = percentage
            grade, points = grade_for_percentage(
                examination.school_class.name, exact_percentage
            )
            if grade:
                has_points = True
                grades_by_subject[subject.id][(points, grade)] += 1
                points_by_enrollment[mark.enrollment_id] += points
                grades_by_enrollment[mark.enrollment_id][subject.id] = grade

        previous = _previous_percentages(
            examination,
            [enrollment.student_id for enrollment in enrollments.values()],
            list(subject_names),
        )
        previous_by_subject = defaultdict(list)
        for student_marks in previous.values():
            for subject_id, percentage in student_marks.items():
                previous_by_subject[subject_id].append(percentage)

        students = []
        for enrollment in enrollments.values():
            scores = by_enrollment[enrollment.id]
            before = previous.get(enrollment.student_id, {})
            # Only subjects sat both times, so a missed paper doesn't skew it.
            changes = [scores[key] - before[key] for key in scores if key in before]
            students.append(
                {
                    "id": enrollment.id,
                    "name": _name(enrollment.student),
                    "photo": (
                        request.build_absolute_uri(enrollment.student.photo.url)
                        if enrollment.student.photo
                        else None
                    ),
                    "marks": {key: round(value, 2) for key, value in scores.items()},
                    "previous": {key: round(value, 2) for key, value in before.items()},
                    "grades": grades_by_enrollment[enrollment.id],
                    "total": round(sum(scores.values()), 2) if scores else None,
                    "mean": (
                        round(sum(scores.values()) / len(scores), 2) if scores else None
                    ),
                    "points": (
                        points_by_enrollment[enrollment.id]
                        if has_points and scores
                        else None
                    ),
                    "deviation": (
                        round(sum(changes) / len(changes), 2) if changes else None
                    ),
                }
            )
        students.sort(key=lambda student: student["name"].casefold())

        return Response(
            {
                "examination": examination.title,
                "class_name": examination.school_class.name,
                "levels": _levels(examination.school_class.name),
                "student_count": student_count,
                "marks_recorded": len(percentages),
                "average_percentage": (
                    round(sum(percentages) / len(percentages), 2)
                    if percentages
                    else None
                ),
                "students": students,
                "subjects": [
                    {
                        "id": subject_id,
                        "name": name,
                        "marks_recorded": len(by_subject[subject_id]),
                        "average_percentage": round(
                            sum(by_subject[subject_id]) / len(by_subject[subject_id]), 2
                        ),
                        "previous_average_percentage": (
                            round(
                                sum(previous_by_subject[subject_id])
                                / len(previous_by_subject[subject_id]),
                                2,
                            )
                            if previous_by_subject[subject_id]
                            else None
                        ),
                        "highest_percentage": round(max(by_subject[subject_id]), 2),
                        "lowest_percentage": round(min(by_subject[subject_id]), 2),
                        "grade_distribution": [
                            {"grade": grade, "students": count}
                            for (points, grade), count in sorted(
                                grades_by_subject[subject_id].items(), reverse=True
                            )
                        ],
                    }
                    for subject_id, name in sorted(
                        subject_names.items(), key=lambda item: item[1]
                    )
                ],
            }
        )
