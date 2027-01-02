import os

from django.db import models
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.storage import FileSystemStorage






# Create your models here.
class AcademicYear(models.Model):
    year = models.PositiveIntegerField(unique=True)  # e.g. 2026
    start_date = models.DateField()  # e.g. 2026-01-01
    end_date = models.DateField()    # e.g. 2026-12-31
    is_active = models.BooleanField(default=False)

    class Meta:  # this is to show the newest year
        ordering = ["-year"] # the - is to show the newest year first

    def __str__(self):
        return str(self.year)


class Term(models.Model):
    class TermName(models.TextChoices):
        TERM_1 = "TERM_1", "Term 1"
        TERM_2 = "TERM_2", "Term 2"              # to avoid errors(spelling)
        TERM_3 = "TERM_3", "Term 3"

    academic_year = models.ForeignKey(
        AcademicYear,
        on_delete=models.CASCADE,
        related_name="terms",
    )
    name = models.CharField(max_length=20, choices=TermName.choices)
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=False)

    class Meta:
        ordering = ["academic_year", "start_date"]
        unique_together = ["academic_year", "name"]  # no duplicate "Term 1" in same year

    def __str__(self):
        return f"{self.get_name_display()} - {self.academic_year.year}"

class SchoolClass(models.Model):
    name = models.CharField(max_length=50, unique=True)  # e.g. "Grade 8"
    class_teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="classes_taught",
        limit_choices_to={"role": "TEACHER"},
    )

    class Meta:
        verbose_name_plural = "school classes"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Subject(models.Model):
    name = models.CharField(max_length=100, unique=True)  # e.g. "Mathematics"
    code = models.CharField(max_length=20, unique=True, blank=True, null=True)  # e.g. "MATH101"

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SubjectClass(models.Model):
    """A class that takes a subject, and who teaches it there."""

    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="taught_in")
    school_class = models.ForeignKey(
        SchoolClass, on_delete=models.CASCADE, related_name="subjects_taken"
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subjects_taught",
        limit_choices_to={"role": "TEACHER"},
    )

    class Meta:
        verbose_name_plural = "subject classes"
        ordering = ["school_class__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["subject", "school_class"], name="one_teacher_per_subject_per_class"
            )
        ]

    def __str__(self):
        return f"{self.subject} - {self.school_class}"


class Enrollment(models.Model):
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,   # instead of importing User directly — this is the correct way to reference your custom user model from a different app.
        on_delete=models.CASCADE,
        related_name="enrollments",
        limit_choices_to={"role": "STUDENT"}, #dmin dropdown for picking a student, only show users where role = STUDENT
    )
    school_class = models.ForeignKey(
        SchoolClass,
        on_delete=models.CASCADE,
        related_name="enrollments",
    )
    academic_year = models.ForeignKey(
        AcademicYear,
        on_delete=models.CASCADE,
        related_name="enrollments",
    )
    date_enrolled = models.DateField(auto_now_add=True)  # automatically records today's date the first time this row is created. You don't set it manually

    class Meta:
        unique_together = ["student", "academic_year"] #enforces "one enrollment per student per year." If you try to enroll the same student twice in the same year, the database itself will reject it
        ordering = ["academic_year", "school_class"]

    def __str__(self):
        return f"{self.student.username} - {self.school_class} ({self.academic_year})"


class Leaver(models.Model):
    """A student who isn't coming back for this year, so they need no class."""

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="leaving",
        limit_choices_to={"role": "STUDENT"},
    )
    academic_year = models.ForeignKey(
        AcademicYear, on_delete=models.CASCADE, related_name="leavers"
    )

    class Meta:
        unique_together = ["student", "academic_year"]

    def __str__(self):
        return f"{self.student.username} left before {self.academic_year}"



NO_SCHOOL = "There is no school on Saturday and Sunday."


def is_school_day(day):
    return day.weekday() < 5  # Monday is 0


class Attendance(models.Model):
    class Status(models.TextChoices):
        PRESENT = "PRESENT", "Present"
        ABSENT = "ABSENT", "Absent"
        LATE = "LATE", "Late"
        EXCUSED = "EXCUSED", "Excused"

    enrollment = models.ForeignKey(
        Enrollment,
        on_delete=models.CASCADE,
        related_name="attendance_records",
    )
    date = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices)
    reason = models.CharField(max_length=255, blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attendance_recorded",
        limit_choices_to={"role": "TEACHER"},
    )
    # When recorded_by marked it. Empty for what was marked before we kept the time.
    recorded_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        verbose_name_plural = "attendance"
        ordering = ["-date"]
        unique_together = ["enrollment", "date"] #stops a student from accidentally getting two attendance records on the same day. One record per student per day

    def clean(self):
        if self.date and not is_school_day(self.date):
            raise ValidationError({"date": NO_SCHOOL})

    def __str__(self):
        return f"{self.enrollment.student.username} - {self.date} - {self.get_status_display()}"
class Period(models.Model):
    name = models.CharField(max_length=50, unique=True)  # "Period 1", "Break", "Lunch"
    start_time = models.TimeField()
    end_time = models.TimeField()
    # False for fixed activities and breaks, so no lesson can be placed in them
    is_lesson = models.BooleanField(default=True)

    class Meta:
        ordering = ["start_time"]

    def __str__(self):
        return f"{self.name} ({self.start_time:%H:%M}-{self.end_time:%H:%M})"

    def clean(self):
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError("The end time must be after the start time.")


class Lesson(models.Model):
    class Day(models.IntegerChoices):
        MONDAY = 1, "Monday"
        TUESDAY = 2, "Tuesday"
        WEDNESDAY = 3, "Wednesday"
        THURSDAY = 4, "Thursday"
        FRIDAY = 5, "Friday"

    term = models.ForeignKey(Term, on_delete=models.CASCADE, related_name="lessons")
    school_class = models.ForeignKey(
        SchoolClass, on_delete=models.CASCADE, related_name="lessons"
    )
    day = models.PositiveSmallIntegerField(choices=Day.choices)
    period = models.ForeignKey(
        Period, on_delete=models.PROTECT, related_name="lessons"
    )
    subject = models.ForeignKey(
        Subject, on_delete=models.PROTECT, related_name="lessons"
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="lessons_taught",
        limit_choices_to={"role": "TEACHER"},
    )
    room = models.CharField(max_length=50, blank=True)
    is_double = models.BooleanField(default=False)

    class Meta:
        ordering = ["day", "period__start_time"]
        constraints = [
            # A class can only have one lesson at a time
            models.UniqueConstraint(
                fields=["term", "school_class", "day", "period"],
                name="one_lesson_per_class_per_slot",
                violation_error_message="This class already has a lesson in that period.",
            ),
            # A teacher can only be in one place at a time
            models.UniqueConstraint(
                fields=["term", "teacher", "day", "period"],
                name="one_lesson_per_teacher_per_slot",
                violation_error_message="This teacher is already teaching another class in that period.",
            ),
        ]

    def __str__(self):
        return (
            f"{self.school_class} - {self.get_day_display()} "
            f"{self.period.name} - {self.subject}"
        )

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # Imported here, because that file needs the models
        from .subject_teachers import follow_timetable

        follow_timetable(self.term, self.school_class_id, self.subject_id)

    def clean(self):
        if self.period_id and not self.period.is_lesson:
            raise ValidationError({"period": "Lessons can't be placed in this period."})
        if (
            not self.period_id
            or not self.term_id
            or not self.school_class_id
            or not self.teacher_id
        ):
            return

        next_period = Period.objects.filter(
            is_lesson=True,
            start_time=self.period.end_time,
        ).first()

        if self.is_double and not next_period:
            raise ValidationError(
                {"is_double": "A double lesson needs an immediately following lesson period."}
            )

        if self.is_double and Lesson.objects.filter(
            term_id=self.term_id,
            school_class_id=self.school_class_id,
            day=self.day,
            period=next_period,
        ).exclude(pk=self.pk).exists():
            raise ValidationError(
                {"is_double": "The next period is already used by this class."}
            )

        if self.is_double and Lesson.objects.filter(
            term_id=self.term_id,
            teacher_id=self.teacher_id,
            day=self.day,
            period=next_period,
        ).exclude(school_class_id=self.school_class_id).exists():
            raise ValidationError(
                {"is_double": "The teacher is already teaching another class in the next period."}
            )

        previous_double = Lesson.objects.filter(
            term_id=self.term_id,
            day=self.day,
            is_double=True,
            period__end_time=self.period.start_time,
        ).exclude(pk=self.pk)
        if previous_double.filter(school_class_id=self.school_class_id).exists():
            raise ValidationError(
                {"period": "This class already has a double lesson in the previous period."}
            )
        if previous_double.filter(teacher_id=self.teacher_id).exists():
            raise ValidationError(
                {"teacher": "This teacher already has a double lesson in the previous period."}
            )


class Examination(models.Model):
    title = models.CharField(max_length=100)
    term = models.ForeignKey(Term, on_delete=models.PROTECT, related_name="examinations")
    school_class = models.ForeignKey(
        SchoolClass, on_delete=models.PROTECT, related_name="examinations"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="examinations_created",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    released_at = models.DateTimeField(null=True, blank=True)
    include_rankings = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at", "title"]
        constraints = [
            models.UniqueConstraint(
                fields=["title", "term", "school_class"],
                name="unique_exam_title_per_class_term",
            )
        ]

    def __str__(self):
        return f"{self.title} - {self.school_class} ({self.term})"


class ExaminationSubject(models.Model):
    examination = models.ForeignKey(
        Examination, on_delete=models.CASCADE, related_name="exam_subjects"
    )
    subject = models.ForeignKey(
        Subject, on_delete=models.PROTECT, related_name="examination_subjects"
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="examination_subjects",
        limit_choices_to={"role": "TEACHER"},
    )
    max_score = models.DecimalField(max_digits=7, decimal_places=2, default=100)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["subject__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "subject"],
                name="unique_subject_per_examination",
            )
        ]

    def __str__(self):
        return f"{self.examination}: {self.subject}"


class ExaminationMark(models.Model):
    examination_subject = models.ForeignKey(
        ExaminationSubject, on_delete=models.CASCADE, related_name="marks"
    )
    enrollment = models.ForeignKey(
        Enrollment, on_delete=models.CASCADE, related_name="examination_marks"
    )
    score = models.DecimalField(max_digits=7, decimal_places=2)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["enrollment__student__last_name", "enrollment__student__first_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["examination_subject", "enrollment"],
                name="unique_mark_per_exam_subject_enrollment",
            )
        ]

    def __str__(self):
        return f"{self.enrollment} - {self.examination_subject}: {self.score}"


class ExaminationAbsence(models.Model):
    """This student missed this paper. They have no mark for it."""

    examination_subject = models.ForeignKey(
        ExaminationSubject, on_delete=models.CASCADE, related_name="absences"
    )
    enrollment = models.ForeignKey(
        Enrollment, on_delete=models.CASCADE, related_name="examination_absences"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["examination_subject", "enrollment"],
                name="one_absence_per_paper",
            )
        ]

    def __str__(self):
        return f"{self.enrollment} missed {self.examination_subject}"


class ReportComment(models.Model):
    """What the class teacher wrote on a student's report card."""

    examination = models.ForeignKey(
        Examination, on_delete=models.CASCADE, related_name="report_comments"
    )
    enrollment = models.ForeignKey(
        Enrollment, on_delete=models.CASCADE, related_name="report_comments"
    )
    text = models.TextField(max_length=300)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["examination", "enrollment"],
                name="one_comment_per_report_card",
            )
        ]

    def __str__(self):
        return f"{self.enrollment} - {self.examination}"


class TranscriptRelease(models.Model):
    """This student may download their transcript. The office allows it for someone
    who moves to another school and has cleared with this one."""

    student = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="transcript_release",
        limit_choices_to={"role": "STUDENT"},
    )
    allowed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="transcripts_allowed",
    )
    allowed_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.student.username} may download their transcript"


class PrivateStorage(FileSystemStorage):
    """Not in media/, which anyone can open. The API checks who is asking first."""

    base_url = None

    @property
    def base_location(self):
        return settings.PRIVATE_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)


class Announcement(models.Model):
    """A short text for everyone, the teachers, the students or some classes."""

    class Audience(models.TextChoices):
        EVERYONE = "EVERYONE", "Everyone"
        TEACHERS = "TEACHERS", "Teachers"
        STUDENTS = "STUDENTS", "Students"
        CLASSES = "CLASSES", "Classes"

    title = models.CharField(max_length=80)
    text = models.TextField(max_length=5000)
    audience = models.CharField(max_length=10, choices=Audience.choices)
    # Only for CLASSES: their students, in the year below
    classes = models.ManyToManyField(
        SchoolClass, related_name="announcements", blank=True
    )
    # The year it was sent in, so next year's students don't become its readers
    academic_year = models.ForeignKey(
        AcademicYear,
        on_delete=models.SET_NULL,
        null=True,
        related_name="announcements",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="announcements",
    )
    # Sent by an administrator. People see "School office" and not a name.
    from_office = models.BooleanField(default=False)
    file = models.FileField(storage=PrivateStorage, blank=True)
    # What it was called on the sender's computer
    file_name = models.CharField(max_length=255, blank=True)
    until = models.DateField(null=True, blank=True)  # the last day it is shown
    pinned = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.title


class AnnouncementRead(models.Model):
    """This person has opened this announcement."""

    announcement = models.ForeignKey(
        Announcement, on_delete=models.CASCADE, related_name="reads"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="announcements_read",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["announcement", "user"], name="one_read_per_person"
            )
        ]

    def __str__(self):
        return f"{self.user.username} read {self.announcement}"
