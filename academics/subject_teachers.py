"""Which classes take a subject and who teaches it there, in step with the timetable."""
from collections import Counter, defaultdict

from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import (
    Enrollment,
    ExaminationMark,
    ExaminationSubject,
    Lesson,
    Period,
    SubjectClass,
    Term,
)
from .school_year import current_academic_year, current_term


class SubjectError(Exception):
    """The message is shown to the administrator."""


def name_of(user):
    return user.get_full_name() or user.username


def _open_lessons():
    """The timetable from now on. The one of a past term stays as it was."""
    return Lesson.objects.filter(term__end_date__gte=timezone.localdate())


def term_shown():
    """The term going on, or the next one during a break."""
    today = timezone.localdate()
    return (
        Term.objects.filter(end_date__gte=today).order_by("start_date").first()
        or current_term(today)
    )


def follow_timetable(term, school_class_id, subject_id):
    """After a change in the timetable: a class with lessons takes the subject,
    and whoever gives all of those lessons is its teacher."""
    if term.end_date < timezone.localdate():
        return
    teachers = set(
        Lesson.objects.filter(
            term=term, school_class_id=school_class_id, subject_id=subject_id
        ).values_list("teacher_id", flat=True)
    )
    link, _ = SubjectClass.objects.get_or_create(
        school_class_id=school_class_id, subject_id=subject_id
    )
    if len(teachers) == 1 and link.teacher_id not in teachers:
        link.teacher_id = teachers.pop()
        link.save(update_fields=["teacher"])


def exam_teachers(term, school_class):
    """{subject id: teacher id}: the papers of a new exam, and who marks them.

    The Subjects page says who teaches what now, also before the class has a
    timetable. For a past term only its own timetable knows.
    """
    givers = defaultdict(set)
    names = {}
    for subject_id, name, teacher_id in Lesson.objects.filter(
        term=term, school_class=school_class
    ).values_list("subject_id", "subject__name", "teacher_id"):
        givers[subject_id].add(teacher_id)
        names[subject_id] = name

    is_past = term.end_date < timezone.localdate()
    teachers = {}
    if not is_past:
        teachers = dict(
            SubjectClass.objects.filter(
                school_class=school_class,
                teacher__is_active=True,
                teacher__role="TEACHER",
            ).values_list("subject_id", "teacher_id")
        )
    for subject_id, people in givers.items():
        if subject_id in teachers:
            continue
        if len(people) > 1:
            raise SubjectError(
                f"{names[subject_id]} in {school_class.name} has more than one teacher. "
                + (
                    "Keep one in the timetable of that term."
                    if is_past
                    else "Choose one on the Subjects page."
                )
            )
        teachers[subject_id] = next(iter(people))

    if not teachers:
        raise SubjectError(
            f"{school_class.name} has no timetable for that term."
            if is_past
            else f"Choose who teaches in {school_class.name} on the Subjects page first."
        )
    return teachers


def describe_subjects(subjects):
    """What the Subjects page shows about each subject."""
    subjects = list(subjects)
    term = term_shown()
    a_week = Counter()
    teachers = defaultdict(dict)
    for lesson in _open_lessons().filter(subject__in=subjects).select_related("teacher"):
        key = (lesson.subject_id, lesson.school_class_id)
        teachers[key][lesson.teacher_id] = name_of(lesson.teacher)
        if term and lesson.term_id == term.pk:
            a_week[key] += 2 if lesson.is_double else 1

    links = defaultdict(list)
    for link in SubjectClass.objects.filter(subject__in=subjects).select_related(
        "school_class", "teacher"
    ):
        teacher = link.teacher
        if teacher and not (teacher.is_active and teacher.role == "TEACHER"):
            teacher = None  # no longer teaches here
        key = (link.subject_id, link.school_class_id)
        links[link.subject_id].append(
            {
                "id": link.school_class_id,
                "name": link.school_class.name,
                "teacher": teacher.pk if teacher else None,
                "teacher_name": name_of(teacher) if teacher else "",
                "lessons": a_week[key],
                # With lessons from now on, it can't be without a teacher
                "in_timetable": key in teachers,
                # Others who give some of the lessons
                "also": sorted(
                    name
                    for pk, name in teachers.get(key, {}).items()
                    if teacher and pk != teacher.pk
                ),
            }
        )

    marked = set(
        ExaminationMark.objects.filter(examination_subject__subject__in=subjects)
        .values_list("examination_subject__subject_id", flat=True)
        .order_by()
        .distinct()
    )
    examined = set(
        ExaminationSubject.objects.filter(subject__in=subjects)
        .values_list("subject_id", flat=True)
        .order_by()
        .distinct()
    )
    taught = set(
        Lesson.objects.filter(subject__in=subjects)
        .values_list("subject_id", flat=True)
        .order_by()
        .distinct()
    )

    def kept_by(pk):
        """Why it can't be deleted. Empty when it can."""
        if pk in marked:
            return "It has exam marks"
        if pk in examined:
            return "It is in an examination"
        return "It has lessons in the timetable" if pk in taught else ""

    return [
        {
            "id": subject.pk,
            "name": subject.name,
            "classes": links[subject.pk],
            "kept_by": kept_by(subject.pk),
        }
        for subject in subjects
    ]


def set_classes(subject, school_classes):
    """The classes that take the subject. Those that stay keep their teacher."""
    wanted = {school_class.pk for school_class in school_classes}
    leaving = subject.taught_in.exclude(school_class__in=wanted)
    busy = (
        _open_lessons()
        .filter(subject=subject, school_class__in=leaving.values("school_class"))
        .select_related("school_class")
        .first()
    )
    if busy:
        raise SubjectError(f"{busy.school_class.name} has lessons in the timetable")
    leaving.delete()
    for pk in wanted:
        SubjectClass.objects.get_or_create(subject=subject, school_class_id=pk)


def set_teacher(link, teacher):
    """Changes who teaches a class, also in its lessons from now on."""
    lessons = list(
        _open_lessons()
        .filter(subject_id=link.subject_id, school_class_id=link.school_class_id)
        .select_related("period")
    )
    if lessons and not teacher:
        raise SubjectError("The lessons in the timetable need a teacher")
    moving = [lesson for lesson in lessons if lesson.teacher_id != teacher.pk]
    if moving:
        _refuse_clash(moving, teacher)
    try:
        with transaction.atomic():
            link.teacher = teacher
            link.save(update_fields=["teacher"])
            Lesson.objects.filter(pk__in=[lesson.pk for lesson in moving]).update(
                teacher=teacher
            )
    except IntegrityError as error:
        # The timetable changed at the same moment
        raise SubjectError("The timetable just changed. Try again") from error


def _refuse_clash(moving, teacher):
    """Nobody can be in two classes at once. A double lesson also fills the next period."""
    after = {
        period.start_time: period for period in Period.objects.filter(is_lesson=True)
    }

    def slots(lesson):
        periods = [lesson.period]
        if lesson.is_double and lesson.period.end_time in after:
            periods.append(after[lesson.period.end_time])
        return [((lesson.term_id, lesson.day, period.pk), period) for period in periods]

    taken = {
        slot: other.school_class.name
        for other in Lesson.objects.filter(
            teacher=teacher, term__in={lesson.term_id for lesson in moving}
        ).select_related("period", "school_class")
        for slot, _ in slots(other)
    }
    for lesson in moving:
        for slot, period in slots(lesson):
            if slot in taken:
                raise SubjectError(
                    f"{name_of(teacher)} teaches {taken[slot]} on "
                    f"{lesson.get_day_display()}, {period.name}"
                )


def classes_of(teacher):
    """Each class a teacher takes, with one row for each subject, also before
    its lessons are in the timetable."""
    today = timezone.localdate()
    term = term_shown()
    rows = {
        (link.school_class_id, link.subject_id): [link.school_class, link.subject, 0]
        for link in teacher.subjects_taught.select_related("school_class", "subject")
    }
    # Someone who gives only some of the lessons has no link of their own
    for lesson in teacher.lessons_taught.filter(term=term).select_related(
        "school_class", "subject"
    ):
        row = rows.setdefault(
            (lesson.school_class_id, lesson.subject_id),
            [lesson.school_class, lesson.subject, 0],
        )
        row[2] += 2 if lesson.is_double else 1

    students = Counter(
        Enrollment.objects.filter(
            academic_year=current_academic_year(today),
            school_class__in={class_id for class_id, _ in rows},
        ).values_list("school_class_id", flat=True)
    )
    return [
        {
            "class_id": school_class.pk,
            "class_name": school_class.name,
            "subject_id": subject.pk,
            "subject_name": subject.name,
            "students": students[school_class.pk],
            "lessons": lessons,
        }
        for school_class, subject, lessons in sorted(
            rows.values(), key=lambda row: (row[0].name, row[1].name)
        )
    ]


def marks_to_enter(teacher):
    """The teacher's subjects in exams that are still waiting for their marks."""
    waiting = ExaminationSubject.objects.filter(
        teacher=teacher, submitted_at=None, examination__released_at=None
    ).select_related("subject", "examination__school_class", "examination__term__academic_year")
    return [
        {
            "id": item.pk,
            "exam": item.examination_id,
            "title": item.examination.title,
            "term_label": (
                f"{item.examination.term.get_name_display()} "
                f"{item.examination.term.academic_year.year}"
            ),
            "class_name": item.examination.school_class.name,
            "subject_name": item.subject.name,
        }
        for item in waiting.order_by("examination__school_class__name", "subject__name")
    ]
