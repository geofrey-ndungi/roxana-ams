"""What the admin site shows in its sidebar and on its front page."""

from datetime import timedelta
from urllib.parse import unquote

from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone

from academics.models import (
    Attendance,
    Enrollment,
    ExaminationSubject,
    Lesson,
    Period,
    SchoolClass,
)
from academics.school_year import current_academic_year, current_term


def logo(request):
    return static("admin_site/logo.png")


def styles(request):
    return static("admin_site/admin.css")


def loading_script(request):
    return static("admin_site/loading.js")


def _item(title, icon, model):
    """A sidebar link to the list of a model, such as "academics.term"."""
    app, name = model.split(".")
    return {
        "title": title,
        "icon": icon,
        "link": reverse(f"admin:{app}_{name}_changelist"),
        "permission": lambda request: request.user.has_perm(f"{app}.view_{name}"),
    }


def _people(title, icon, role):
    """A sidebar link to the users with one role."""
    item = _item(title, icon, "accounts.user")
    # A user's own page keeps the filter of the list it was opened from.
    # It arrives there encoded twice.
    item["active"] = lambda request: (
        f"role__exact={role}" in unquote(unquote(request.get_full_path()))
    )
    item["link"] += f"?role__exact={role}"
    return item


def navigation(request):
    # Icon names come from https://fonts.google.com/icons
    return [
        {
            "items": [
                {"title": "Today", "icon": "home", "link": reverse("admin:index")},
                _item("Registers", "fact_check", "academics.attendance"),
                _item("Timetable", "calendar_month", "academics.lesson"),
                _item("Exams", "description", "academics.examination"),
                _item("Marks", "edit", "academics.examinationmark"),
                _item("Announcements", "campaign", "academics.announcement"),
                _people("Students", "group", "STUDENT"),
                _people("Teachers", "person", "TEACHER"),
                _item("Classes", "meeting_room", "academics.schoolclass"),
                _item("Subjects", "book_2", "academics.subject"),
                _item("Enrollments", "how_to_reg", "academics.enrollment"),
            ],
        },
        {
            "separator": True,
            "items": [
                _item("Academic years", "event_note", "academics.academicyear"),
                _item("Terms", "date_range", "academics.term"),
                _item("Periods", "schedule", "academics.period"),
                _people("Admins", "shield_person", "ADMIN"),
                _item("Permission groups", "lock", "auth.group"),
            ],
        },
    ]


def _names(names):
    """"Grade 5", "Grade 5 and Grade 6" or "Grade 5, Grade 6 and Grade 7"."""
    *others, last = names
    return f"{', '.join(others)} and {last}" if others else last


def _commands(user):
    """The buttons under the title, for what this user may do."""
    links = [
        ("Add student", "person_add", "accounts.add_user", "accounts_user_add", "?role=STUDENT"),
        ("Enroll student", "how_to_reg", "academics.add_enrollment", "academics_enrollment_add", ""),
        ("Add exam", "note_add", "academics.add_examination", "academics_examination_add", ""),
        ("Edit timetable", "calendar_month", "academics.change_lesson", "academics_lesson_changelist", ""),
    ]
    return [
        (label, icon, reverse(f"admin:{name}") + query)
        for label, icon, permission, name, query in links
        if user.has_perm(permission)
    ]


def _periods_and_lessons(today, term):
    """Today's lesson periods, and today's lessons by class and period.

    A double lesson is listed under the period after its own as well.
    """
    lessons = {}
    found = Lesson.objects.filter(term=term, day=today.isoweekday()).select_related(
        "subject", "teacher", "period"
    )
    if not found:
        return [], lessons

    periods = list(Period.objects.filter(is_lesson=True))
    now = timezone.localtime().time()
    for period in periods:
        period.is_now = period.start_time <= now < period.end_time
    starts = {period.start_time: period for period in periods}

    for lesson in found:
        lessons[lesson.school_class_id, lesson.period_id] = lesson
        after = starts.get(lesson.period.end_time)
        if lesson.is_double and after:
            lessons[lesson.school_class_id, after.pk] = lesson
    return periods, lessons


def _missing_marks():
    """Papers of unreleased exams that still have marks to be entered."""
    papers = (
        ExaminationSubject.objects.filter(examination__released_at__isnull=True)
        .select_related("examination__school_class", "examination__term", "subject", "teacher")
        .annotate(entered=Count("marks"))
        .order_by("-examination__created_at", "subject__name")
    )
    sizes = {
        (row["school_class"], row["academic_year"]): row["size"]
        for row in Enrollment.objects.order_by()
        .values("school_class", "academic_year")
        .annotate(size=Count("pk"))
    }
    missing = []
    for paper in papers:
        exam = paper.examination
        paper.size = sizes.get((exam.school_class_id, exam.term.academic_year_id), 0)
        if paper.entered < paper.size:
            missing.append(paper)
    return missing[:8]


def _attention(classes, term_now, year):
    """Things to put right, each with the page to do it on."""
    attention = []
    if term_now is None:
        attention.append(("No term covers today", reverse("admin:academics_term_changelist")))

    without_teacher = [c for c in classes if c.class_teacher is None]
    if without_teacher:
        if len(without_teacher) == 1:
            link = reverse("admin:academics_schoolclass_change", args=[without_teacher[0].pk])
        else:
            link = reverse("admin:academics_schoolclass_changelist")
        verb = "has" if len(without_teacher) == 1 else "have"
        names = _names([c.name for c in without_teacher])
        attention.append((f"{names} {verb} no class teacher", link))

    User = get_user_model()
    not_enrolled = (
        User.objects.filter(role=User.Role.STUDENT, is_active=True)
        .exclude(pk__in=Enrollment.objects.filter(academic_year=year).values("student"))
        .count()
    )
    if not_enrolled:
        attention.append(
            (
                f"{not_enrolled} {'student has' if not_enrolled == 1 else 'students have'}"
                f" no class{f' in {year}' if year else ''}",
                reverse("admin:academics_enrollment_add"),
            )
        )
    return attention


def dashboard(request, context):
    today = timezone.localdate()
    user = request.user

    # Everyone's changes for those who may see the log, else only their own
    changes = LogEntry.objects.select_related("user", "content_type")
    if not user.has_perm("admin.view_logentry"):
        changes = changes.filter(user=user)

    context.update(
        {
            "today": today,
            "commands": _commands(user),
            "changes": changes[:6],
            # The rest of the page shows the whole school, so it needs these.
            "show_school": user.has_perms(
                [
                    "accounts.view_user",
                    "academics.view_attendance",
                    "academics.view_enrollment",
                    "academics.view_examination",
                    "academics.view_lesson",
                    "academics.view_schoolclass",
                    "academics.view_term",
                ]
            ),
        }
    )
    if not context["show_school"]:
        return context

    # The same year and term as the app's own dashboards
    year = current_academic_year(today)
    term = current_term(today)
    term_now = term if term and term.start_date <= today <= term.end_date else None

    classes = list(
        SchoolClass.objects.select_related("class_teacher")
        .annotate(size=Count("enrollments", filter=Q(enrollments__academic_year=year)))
        .order_by("name")
    )
    registers = {
        row["enrollment__school_class"]: row
        for row in Attendance.objects.filter(date=today, enrollment__academic_year=year)
        .order_by()
        .values("enrollment__school_class")
        .annotate(
            present=Count(
                "pk",
                filter=Q(status__in=[Attendance.Status.PRESENT, Attendance.Status.LATE]),
            )
        )
    }
    periods, lessons = _periods_and_lessons(today, term)
    registers_url = reverse("admin:academics_attendance_changelist")
    is_school_day = term_now is not None and today.isoweekday() <= 5

    rows = []
    for school_class in classes:
        register = registers.get(school_class.pk)
        rows.append(
            {
                "class": school_class,
                "size": school_class.size,
                "taken": register is not None,
                "present": register["present"] if register else None,
                "is_missing": is_school_day and school_class.size > 0 and register is None,
                "register_link": f"{registers_url}?date__exact={today}"
                f"&enrollment__school_class__id__exact={school_class.pk}",
                "lessons": [
                    (lessons.get((school_class.pk, period.pk)), period.is_now)
                    for period in periods
                ],
            }
        )

    missing = [row["class"].name for row in rows if row["is_missing"]]
    if missing:
        if len(missing) > 1 and not registers:
            context["missing_registers"] = "No class has a register yet."
        else:
            verb = "has" if len(missing) == 1 else "have"
            context["missing_registers"] = f"{_names(missing)} {verb} no register yet."
    if term_now:
        first_monday = term_now.start_date - timedelta(days=term_now.start_date.weekday())
        context["week"] = (today - first_monday).days // 7 + 1

    context.update(
        {
            "term_now": term_now,
            "periods": periods,
            "rows": rows,
            "attention": _attention(classes, term_now, year),
            "missing_marks": _missing_marks(),
        }
    )
    return context
