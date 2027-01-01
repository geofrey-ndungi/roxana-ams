"""Fills the timetable of an empty term with the lessons of another one."""
from django.db import IntegrityError, transaction

from .models import Lesson, Term
from .subject_teachers import follow_timetable


class CopyError(Exception):
    """The message is shown to the administrator."""


def _why_not(lesson):
    """Why a lesson can't be used in a new term. Empty when it can."""
    if not lesson.teacher.is_active or lesson.teacher.role != "TEACHER":
        name = lesson.teacher.get_full_name() or lesson.teacher.username
        return f"{name} no longer teaches here"
    if not lesson.period.is_lesson:
        return f"{lesson.period.name} is no longer a lesson"
    return ""


def _lessons_with_details():
    return Lesson.objects.select_related("school_class", "period", "subject", "teacher")


def list_sources(target):
    """The other terms that have lessons, the newest first."""
    sources = {}
    lessons = (
        _lessons_with_details()
        .exclude(term=target)
        .order_by("-term__start_date", "school_class__name", "day", "period__start_time")
    )
    for lesson in lessons:
        source = sources.setdefault(
            lesson.term_id, {"id": lesson.term_id, "lessons": 0, "classes": set(), "skipped": []}
        )
        reason = _why_not(lesson)
        if reason:
            source["skipped"].append(
                {
                    "id": lesson.pk,
                    "class_name": lesson.school_class.name,
                    "subject_name": lesson.subject.name,
                    "day": lesson.day,
                    "period_name": lesson.period.name,
                    "reason": reason,
                }
            )
        else:
            source["lessons"] += 1
            source["classes"].add(lesson.school_class_id)
    return [{**source, "classes": len(source["classes"])} for source in sources.values()]


def copy_lessons(source, target):
    """Copies what can be copied. The old lessons stay as they are."""
    try:
        with transaction.atomic():
            # Locked, so pressing Import twice can't fill the term twice
            Term.objects.select_for_update().get(pk=target.pk)
            if target.lessons.exists():
                raise CopyError("This term already has lessons.")
            copies = [
                Lesson(
                    term=target,
                    school_class_id=lesson.school_class_id,
                    day=lesson.day,
                    period_id=lesson.period_id,
                    subject_id=lesson.subject_id,
                    teacher_id=lesson.teacher_id,
                    room=lesson.room,
                    is_double=lesson.is_double,
                )
                for lesson in _lessons_with_details().filter(term=source)
                if not _why_not(lesson)
            ]
            if not copies:
                raise CopyError("There are no lessons to import from that term.")
            Lesson.objects.bulk_create(copies)
            # bulk_create doesn't call save(), which does this for one lesson
            for class_id, subject_id in {(c.school_class_id, c.subject_id) for c in copies}:
                follow_timetable(target, class_id, subject_id)
    except IntegrityError as error:
        # Someone added a lesson by hand at the same moment
        raise CopyError("This term already has lessons.") from error
    return _lessons_with_details().filter(term=target)
