from django.contrib import admin
from unfold.admin import ModelAdmin as UnfoldAdmin
from unfold.admin import TabularInline
from .models import (
    Announcement,
    AcademicYear,
    Term,
    SchoolClass,
    Subject,
    SubjectClass,
    Enrollment,
    Attendance,
    Period,
    Lesson,
    Examination,
    ExaminationSubject,
    ExaminationMark,
)

# What the names of these are made of. Loaded together with them, or a list of 800
# would ask the database for every name one by one.
NAMED_WITH = {
    Term: ["academic_year"],
    Enrollment: ["student", "school_class", "academic_year"],
    Examination: ["school_class", "term__academic_year"],
    ExaminationSubject: [
        "subject",
        "examination__school_class",
        "examination__term__academic_year",
    ],
}


def with_names(model):
    return model._default_manager.select_related(*NAMED_WITH.get(model, []))


class ModelAdmin(UnfoldAdmin):
    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        if db_field.related_model in NAMED_WITH:
            kwargs.setdefault("queryset", with_names(db_field.related_model))
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


class NamedFilter(admin.RelatedFieldListFilter):
    def field_choices(self, field, request, model_admin):
        rows = with_names(field.related_model).order_by(
            *self.field_admin_ordering(field, request, model_admin)
        )
        return [(row.pk, str(row)) for row in rows]


class TermInline(TabularInline):
    model = Term
    extra = 1
    exclude = ["is_active"]  # the dates decide it (school_year.py)


@admin.register(AcademicYear)
class AcademicYearAdmin(ModelAdmin):
    list_display = ["year", "start_date", "end_date"]
    exclude = ["is_active"]
    inlines = [TermInline]


@admin.register(Term)
class TermAdmin(ModelAdmin):
    list_display = ["name", "academic_year", "start_date", "end_date"]
    exclude = ["is_active"]
    list_filter = ["academic_year"]

@admin.register(SchoolClass)
class SchoolClassAdmin(ModelAdmin):
    list_display = ["name", "class_teacher"]
    search_fields = ["name"]


class SubjectClassInline(TabularInline):
    model = SubjectClass
    extra = 0


@admin.register(Subject)
class SubjectAdmin(ModelAdmin):
    list_display = ["name", "code"]
    search_fields = ["name", "code"]
    inlines = [SubjectClassInline]

@admin.register(Enrollment)
class EnrollmentAdmin(ModelAdmin):
    list_display = ["student", "school_class", "academic_year", "date_enrolled"]
    list_filter = ["academic_year", "school_class"]


@admin.register(Attendance)
class AttendanceAdmin(ModelAdmin):
    list_display = ["enrollment", "date", "status", "recorded_by"]
    list_filter = ["status", "date", "enrollment__school_class"]
    list_select_related = [
        *(f"enrollment__{name}" for name in NAMED_WITH[Enrollment]),
        "recorded_by",
    ]

@admin.register(Period)
class PeriodAdmin(ModelAdmin):
    list_display = ["name", "start_time", "end_time", "is_lesson"]


@admin.register(Lesson)
class LessonAdmin(ModelAdmin):
    list_display = [
        "term", "school_class", "day", "period", "subject", "teacher", "room",
        "is_double",
    ]
    list_filter = [("term", NamedFilter), "school_class", "teacher", "day"]
    list_select_related = [
        "term__academic_year", "school_class", "period", "subject", "teacher",
    ]


class ExaminationSubjectInline(TabularInline):
    model = ExaminationSubject
    extra = 0
    readonly_fields = ["submitted_at"]


@admin.register(Examination)
class ExaminationAdmin(ModelAdmin):
    list_display = ["title", "school_class", "term", "released_at", "include_rankings"]
    list_filter = [("term", NamedFilter), "school_class", "released_at"]
    list_select_related = NAMED_WITH[Examination]
    inlines = [ExaminationSubjectInline]


@admin.register(ExaminationMark)
class ExaminationMarkAdmin(ModelAdmin):
    list_display = ["enrollment", "examination_subject", "score", "updated_at"]
    list_filter = [
        ("examination_subject__examination", NamedFilter),
        "examination_subject__subject",
    ]
    list_select_related = [
        *(f"enrollment__{name}" for name in NAMED_WITH[Enrollment]),
        *(f"examination_subject__{name}" for name in NAMED_WITH[ExaminationSubject]),
    ]


@admin.register(Announcement)
class AnnouncementAdmin(ModelAdmin):
    """To look at and delete. Writing one is on the Announcements page of the app."""

    list_display = ["title", "audience", "author", "created_at", "until", "pinned"]
    list_filter = ["audience", "academic_year"]
    search_fields = ["title", "text"]
    exclude = ["file"]  # only the app can open it

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
