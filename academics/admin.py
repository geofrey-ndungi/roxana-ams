from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline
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

@admin.register(Period)
class PeriodAdmin(ModelAdmin):
    list_display = ["name", "start_time", "end_time", "is_lesson"]


@admin.register(Lesson)
class LessonAdmin(ModelAdmin):
    list_display = [
        "term", "school_class", "day", "period", "subject", "teacher", "room",
        "is_double",
    ]
    list_filter = ["term", "school_class", "teacher", "day"]
    list_select_related = ["term", "school_class", "period", "subject", "teacher"]


class ExaminationSubjectInline(TabularInline):
    model = ExaminationSubject
    extra = 0
    readonly_fields = ["submitted_at"]


@admin.register(Examination)
class ExaminationAdmin(ModelAdmin):
    list_display = ["title", "school_class", "term", "released_at", "include_rankings"]
    list_filter = ["term", "school_class", "released_at"]
    inlines = [ExaminationSubjectInline]


@admin.register(ExaminationMark)
class ExaminationMarkAdmin(ModelAdmin):
    list_display = ["enrollment", "examination_subject", "score", "updated_at"]
    list_filter = ["examination_subject__examination", "examination_subject__subject"]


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
