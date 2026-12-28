import random
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from academics.models import (
    AcademicYear,
    Enrollment,
    Examination,
    ExaminationMark,
    ExaminationSubject,
    Lesson,
    SchoolClass,
    Subject,
    Term,
)


DEMO_TITLE_PREFIX = "DEMO ANALYTICS - "
DEMO_STUDENT_PREFIX = "RX-2026-X"
EXAM_PLANS = (
    ("TERM_1", "Checkpoint", -6),
    ("TERM_1", "Final", -2),
    ("TERM_2", "Checkpoint", 0),
    ("TERM_2", "Final", 4),
    ("TERM_3", "Checkpoint", 8),
    ("TERM_3", "Final", 6),
)


class Command(BaseCommand):
    help = "Creates repeatable released Grade 5 demo exam results for analytics testing."

    def add_arguments(self, parser):
        parser.add_argument(
            "--clear",
            action="store_true",
            help="Delete only the Grade 5 demo analytics examinations created by this command.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        grade_five = SchoolClass.objects.filter(name="Grade 5").first()
        if options["clear"]:
            exams = Examination.objects.filter(
                school_class__name="Grade 5",
                term__academic_year__year=2026,
                title__startswith=DEMO_TITLE_PREFIX,
            )
            total = exams.count()
            exams.delete()
            self.stdout.write(self.style.SUCCESS(f"Deleted {total} demo examinations."))
            return

        if grade_five is None:
            raise CommandError("Grade 5 does not exist. Run seed_school first.")

        year = AcademicYear.objects.filter(year=2026).first()
        if year is None:
            raise CommandError("Academic year 2026 does not exist.")

        all_enrollments = list(
            Enrollment.objects.filter(
                school_class=grade_five,
                academic_year=year,
            )
            .select_related("student")
            .order_by("student__admission_number")
        )
        demo_enrollments = [
            enrollment
            for enrollment in all_enrollments
            if (enrollment.student.admission_number or "").startswith(
                DEMO_STUDENT_PREFIX
            )
        ]
        if not demo_enrollments:
            raise CommandError(
                "No seeded Grade 5 demo students found. Run seed_school first."
            )
        if len(demo_enrollments) != len(all_enrollments):
            raise CommandError(
                "Grade 5 has non-demo students enrolled in 2026; refusing to publish "
                "demo results to a class containing real students."
            )

        terms = {
            term.name: term
            for term in Term.objects.filter(academic_year=year)
        }
        missing_terms = {
            name for name, _, _ in EXAM_PLANS if name not in terms
        }
        if missing_terms:
            raise CommandError(
                "Missing 2026 terms: " + ", ".join(sorted(missing_terms))
            )

        subject_teachers = {}
        lessons = (
            Lesson.objects.filter(
                school_class=grade_five,
                term__academic_year=year,
            )
            .select_related("subject", "teacher")
            .order_by("term__start_date", "period__start_time", "id")
        )
        for lesson in lessons:
            subject_teachers.setdefault(
                lesson.subject_id,
                (lesson.subject, lesson.teacher),
            )

        if not subject_teachers and grade_five.class_teacher_id:
            for subject in Subject.objects.order_by("name"):
                subject_teachers[subject.id] = (subject, grade_five.class_teacher)
        if not subject_teachers:
            raise CommandError(
                "Grade 5 has no subject lessons or class teacher to assign to demo exams."
            )

        creator_id = (
            Examination.objects.filter(school_class=grade_five)
            .values_list("created_by_id", flat=True)
            .first()
            or User.objects.filter(role="ADMIN")
            .values_list("id", flat=True)
            .first()
        )
        if creator_id is None:
            raise CommandError("No administrator is available to own the demo exams.")
        creator = User.objects.get(pk=creator_id)

        ordered_subjects = sorted(
            subject_teachers.values(),
            key=lambda item: item[0].name.casefold(),
        )
        subject_bias = {
            subject.id: (index % 5 - 2) * 2
            for index, (subject, _) in enumerate(ordered_subjects)
        }
        count = len(demo_enrollments)
        student_spread = max((count - 1) / 2, 1)
        created_exams = 0
        created_marks = 0

        for term_name, exam_stage, trend in EXAM_PLANS:
            term = terms[term_name]
            title = (
                f"{DEMO_TITLE_PREFIX}{term.get_name_display()} "
                f"{year.year} {exam_stage}"
            )
            examination, was_created = Examination.objects.get_or_create(
                title=title,
                term=term,
                school_class=grade_five,
                defaults={
                    "created_by": creator,
                    "released_at": timezone.now(),
                    "include_rankings": False,
                },
            )
            created_exams += int(was_created)
            if examination.released_at is None:
                examination.released_at = timezone.now()
                examination.save(update_fields=["released_at"])

            assignments = []
            for subject, teacher in ordered_subjects:
                assignment, _ = ExaminationSubject.objects.get_or_create(
                    examination=examination,
                    subject=subject,
                    defaults={"teacher": teacher, "max_score": Decimal("100")},
                )
                assignments.append(assignment)
                if assignment.submitted_at is None:
                    assignment.submitted_at = timezone.now()
                    assignment.save(update_fields=["submitted_at"])

            existing_marks = {
                (mark.examination_subject_id, mark.enrollment_id): mark
                for mark in ExaminationMark.objects.filter(
                    examination_subject__examination=examination,
                    enrollment__in=demo_enrollments,
                )
            }
            marks_to_create = []
            marks_to_update = []
            for subject, _ in ordered_subjects:
                assignment = next(
                    assignment
                    for assignment in assignments
                    if assignment.subject_id == subject.id
                )
                for student_index, enrollment in enumerate(demo_enrollments):
                    student_factor = (
                        (
                            student_index - (count - 1) / 2
                        )
                        / student_spread
                        * 14
                    )
                    seed_key = (
                        f"{examination.id}:{enrollment.student.admission_number}:"
                        f"{subject.id}"
                    )
                    variation = random.Random(seed_key).randint(-6, 6)
                    score = int(
                        max(
                            30,
                            min(
                                99,
                                round(
                                    66
                                    + student_factor
                                    + subject_bias[subject.id]
                                    + trend
                                    + variation
                                ),
                            ),
                        )
                    )
                    key = (assignment.id, enrollment.id)
                    existing = existing_marks.get(key)
                    if existing is None:
                        marks_to_create.append(
                            ExaminationMark(
                                examination_subject=assignment,
                                enrollment=enrollment,
                                score=Decimal(score),
                            )
                        )
                    elif existing.score != Decimal(score):
                        existing.score = Decimal(score)
                        marks_to_update.append(existing)

            ExaminationMark.objects.bulk_create(marks_to_create, batch_size=500)
            ExaminationMark.objects.bulk_update(
                marks_to_update,
                ["score"],
                batch_size=500,
            )
            created_marks += len(marks_to_create)
            self.stdout.write(
                f"{title}: {len(assignments)} subjects, "
                f"{len(demo_enrollments)} students, "
                f"{len(marks_to_create)} marks added."
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. {created_exams} exams created; "
                f"{created_marks} marks added or refreshed."
            )
        )
        self.stdout.write(
            "Demo student admission numbers start with RX-2026-X; "
            "accounts were created by seed_school."
        )
