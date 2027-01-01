"""Announcements: who sees them, who has read them, and the files that go with them."""
from pathlib import Path
from uuid import uuid4

from django.db.models import Case, Exists, F, OuterRef, Q, Value, When
from django.db.models.functions import Concat
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from PIL import Image

from accounts.models import User

from .models import Announcement, AnnouncementRead, Enrollment, SchoolClass
from .school_year import current_academic_year

Audience = Announcement.Audience

MAX_FILE_MB = 5
IMAGE_TYPES = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def _not_ended():
    return Q(until=None) | Q(until__gte=timezone.localdate())


def sent_to(user):
    """What this person receives, without what has ended.

    From before they joined, only what still matters: it is pinned or has a last day.
    """
    announcements = Announcement.objects.filter(
        _not_ended(),
        Q(created_at__gte=user.date_joined) | Q(pinned=True) | Q(until__isnull=False),
    )
    if user.role == "TEACHER":
        return announcements.filter(audience__in=[Audience.EVERYONE, Audience.TEACHERS])
    if user.role == "STUDENT":
        enrollments = Enrollment.objects.filter(student=user)
        # A student who has left isn't enrolled in the year of a new one
        still_here = enrollments.filter(
            academic_year__year__gte=OuterRef("academic_year__year")
        )
        in_class = enrollments.filter(
            academic_year=OuterRef("academic_year"),
            school_class__announcements=OuterRef("pk"),
        )
        return announcements.filter(
            Q(Exists(still_here), audience__in=[Audience.EVERYONE, Audience.STUDENTS])
            | Q(Exists(in_class), audience=Audience.CLASSES)
        )
    return announcements.none()


def visible_to(user):
    """What they received and what they sent. An administrator sees all of them."""
    if user.role == "ADMIN":
        announcements = Announcement.objects.all()
    elif user.role == "TEACHER":
        announcements = Announcement.objects.filter(
            Q(pk__in=sent_to(user).values("pk")) | Q(author=user, from_office=False)
        )
    else:
        announcements = sent_to(user)
    return (
        announcements.annotate(
            # One that has ended goes down with the others
            on_top=Case(When(_not_ended(), then=F("pinned")), default=Value(False))
        )
        .select_related("author", "academic_year")
        .prefetch_related("classes")
        .order_by("-on_top", "-created_at", "-id")
    )


def matching(announcements, words):
    """Looks in the title, the text and the name of the sender."""
    found = Q(title__icontains=words) | Q(text__icontains=words)
    # The office sends as the office, so who wrote it can't be found out this way
    found |= Q(from_office=False, sender_name__icontains=words)
    if words.lower() in "school office":
        found |= Q(from_office=True)
    return announcements.annotate(
        sender_name=Concat("author__first_name", Value(" "), "author__last_name")
    ).filter(found)


def unread_by(user):
    """What was sent before someone joined is never new to them."""
    return (
        sent_to(user)
        .filter(created_at__gte=user.date_joined)
        .exclude(Exists(AnnouncementRead.objects.filter(announcement=OuterRef("pk"), user=user)))
        .order_by("-created_at", "-id")
    )


def can_manage(user, announcement):
    if user.role == "ADMIN":
        return True
    return (
        user.role == "TEACHER"
        and announcement.author_id == user.pk
        and not announcement.from_office
    )


class Readers:
    """Counts who gets these announcements and who has read them, all at once.

    It counts the people who are here now, so "of" goes down when someone leaves.
    """

    def __init__(self, announcements):
        years = [a.academic_year.year for a in announcements if a.academic_year]
        self.teachers = set(
            User.objects.filter(role="TEACHER", is_active=True).values_list("pk", flat=True)
        )
        self.enrolled = list(
            Enrollment.objects.filter(
                academic_year__year__gte=min(years),
                student__is_active=True,
                student__role="STUDENT",
            )
            .order_by()
            .values_list("academic_year__year", "school_class_id", "student_id")
            if years
            else []
        )
        self.joined = dict(
            User.objects.filter(role__in=["TEACHER", "STUDENT"], is_active=True).values_list(
                "pk", "date_joined"
            )
        )
        self.reads = {}
        for announcement_id, user_id in AnnouncementRead.objects.filter(
            announcement__in=[a.pk for a in announcements]
        ).values_list("announcement_id", "user_id"):
            self.reads.setdefault(announcement_id, set()).add(user_id)

    def _receives(self, user_id, announcement):
        """The same rule as sent_to, for who joined after it was sent."""
        joined = self.joined[user_id]
        if joined <= announcement.created_at:
            return True
        if announcement.until:
            return timezone.localdate(joined) <= announcement.until
        return announcement.pinned

    def _people(self, announcement):
        return {
            user_id
            for user_id in self._audience(announcement)
            if self._receives(user_id, announcement)
        }

    def _audience(self, announcement):
        people = set()
        if announcement.audience in (Audience.EVERYONE, Audience.TEACHERS):
            people |= self.teachers
        if announcement.audience == Audience.TEACHERS or not announcement.academic_year:
            return people
        sent_in = announcement.academic_year.year
        if announcement.audience == Audience.CLASSES:
            classes = {school_class.pk for school_class in announcement.classes.all()}
            return {
                student
                for year, class_id, student in self.enrolled
                if year == sent_in and class_id in classes
            }
        return people | {student for year, _, student in self.enrolled if year >= sent_in}

    def count(self, announcement):
        people = self._people(announcement)
        return {
            "read": len(people & self.reads.get(announcement.pk, set())),
            "of": len(people),
        }


def describe(announcements, user):
    """What the page shows. How many have read it is only for who can change it."""
    managed = [a for a in announcements if can_manage(user, a)]
    readers = Readers(managed) if managed else None
    unread = set(
        unread_by(user)
        .filter(pk__in=[a.pk for a in announcements])
        .values_list("pk", flat=True)
    )
    today = timezone.localdate()

    items = []
    for a in announcements:
        author = a.author and (a.author.get_full_name() or a.author.username)
        item = {
            "id": a.pk,
            "title": a.title,
            "text": a.text,
            "file": a.file_name,
            "sender": "School office" if a.from_office else author or "A teacher",
            "from_office": a.from_office,
            "is_mine": a.author_id == user.pk and not a.from_office,
            "sent_at": a.created_at,
            "is_edited": a.edited_at is not None,
            "is_pinned": bool(a.on_top),
            "is_new": a.pk in unread,
            "can_manage": can_manage(user, a),
        }
        if item["can_manage"]:
            item |= {
                "audience": a.audience,
                "classes": [school_class.name for school_class in a.classes.all()],
                "until": a.until,
                "has_ended": a.until is not None and a.until < today,
                **readers.count(a),
            }
        items.append(item)
    return items


def list_recipients(user):
    """Who this person can send to, and how many people that is."""
    year = current_academic_year(timezone.localdate())
    enrolled = Enrollment.objects.filter(
        academic_year=year, student__is_active=True, student__role="STUDENT"
    )
    in_class = {}
    for class_id in enrolled.order_by().values_list("school_class_id", flat=True):
        in_class[class_id] = in_class.get(class_id, 0) + 1

    def classes(queryset):
        return [
            {"id": c.pk, "name": c.name, "students": in_class.get(c.pk, 0)} for c in queryset
        ]

    if user.role == "TEACHER":
        return {"classes": classes(user.classes_taught.all())}

    teachers = User.objects.filter(role="TEACHER", is_active=True).count()
    # Also the ones who are only enrolled in next year so far: they get it too
    students = (
        Enrollment.objects.filter(
            academic_year__year__gte=year.year,
            student__is_active=True,
            student__role="STUDENT",
        )
        .order_by()
        .values("student")
        .distinct()
        .count()
        if year
        else 0
    )
    return {
        "teachers": teachers,
        "students": students,
        "classes": classes(SchoolClass.objects.all()),
    }


def file_problem(upload):
    """What is wrong with a file, or "". It looks inside, because a name proves
    nothing. A good file gets a safe name of its own."""
    if upload.size > MAX_FILE_MB * 1024 * 1024:
        return f"The file is larger than {MAX_FILE_MB} MB"
    kind = ""
    if upload.read(5) == b"%PDF-":
        kind = ".pdf"
    else:
        upload.seek(0)
        try:
            with Image.open(upload) as image:
                kind = IMAGE_TYPES.get(image.format, "")
                image.verify()
        except Exception:  # Pillow raises many kinds for a broken image
            kind = ""
    upload.seek(0)
    if not kind:
        return "Choose a PDF or a photo"
    upload.name = f"{uuid4().hex}{kind}"
    return ""


def content_type(announcement):
    return CONTENT_TYPES[Path(announcement.file.name).suffix]


@receiver(post_delete, sender=Announcement)
def _delete_file(instance, **_):
    if instance.file:
        instance.file.delete(save=False)
