import re

from rest_framework import serializers
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from accounts.models import Guardian, User
from accounts.photos import photo_url
from .models import AcademicYear, Term, SchoolClass, Enrollment, Attendance, Period, Lesson, NO_SCHOOL, is_school_day

class AcademicYearSerializer(serializers.ModelSerializer):  # Translates django objects into JSON
    class Meta:
        model =  AcademicYear
        fields = ["id", "year", "start_date", "end_date", "is_active", ]  #ids of the JSON btw


class TermSerializer(serializers.ModelSerializer):
   class Meta:                     #this is required to tell the Django Rest Framework where to fing the fields/ models
    model = Term
    fields = ["id", "academic_year", "name", "start_date", "end_date", "is_active"]

class SchoolClassSerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolClass
        fields = ["id", "name", "class_teacher"]

        
class EnrollmentSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    photo = serializers.SerializerMethodField()

    class Meta:
        model = Enrollment
        fields = [
            "id", "student", "student_name", "photo",
            "school_class", "academic_year", "date_enrolled",
        ]

    def get_student_name(self, obj):
        # to use the full name if it exists, otherwise fall back to the username
        return obj.student.get_full_name() or obj.student.username

    def get_photo(self, obj):
        return photo_url(self.context["request"], obj.student)

class AttendanceSerializer(serializers.ModelSerializer):
  class Meta:
    model = Attendance
    fields = ["id", "enrollment", "date", "status", "reason", "recorded_by"]

  def validate_date(self, day):
    if not is_school_day(day):
      raise serializers.ValidationError(NO_SCHOOL)
    return day




class PeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = Period
        fields = ["id", "name", "start_time", "end_time", "is_lesson"]


class LessonSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    class_name = serializers.CharField(source="school_class.name", read_only=True)
    teacher_name = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = [
            "id", "term", "school_class", "class_name", "day", "period",
            "subject", "subject_name", "teacher", "teacher_name", "room",
            "is_double",
        ]

    def get_teacher_name(self, obj):
        return obj.teacher.get_full_name() or obj.teacher.username

    def validate(self, attrs):
        lesson = self.instance or Lesson()
        for field, value in attrs.items():
            setattr(lesson, field, value)

        try:
            lesson.clean()
        except ValidationError as exc:
            raise serializers.ValidationError(exc.message_dict) from exc

        return attrs


def check_phone(value):
    """Allows numbers like 0712345678 and +254 712 345 678."""
    if value and not re.fullmatch(r"\+?[0-9][0-9 ()-]{6,18}", value):
        raise serializers.ValidationError("Enter a valid phone number.")
    return value


MAX_PHOTO_MB = 5


def check_photo(value):
    if value and value.size > MAX_PHOTO_MB * 1024 * 1024:
        raise serializers.ValidationError(f"Choose a photo smaller than {MAX_PHOTO_MB} MB.")
    return value


def check_birth(value):
    if value and value >= timezone.localdate():
        raise serializers.ValidationError("The date of birth must be in the past.")
    return value


class GuardianSerializer(serializers.ModelSerializer):
    class Meta:
        model = Guardian
        fields = ["name", "relationship", "phone_number", "email"]

    def validate_phone_number(self, value):
        return check_phone(value)


class EditTeacherSerializer(serializers.ModelSerializer):
    """What an administrator can change on a teacher's page."""

    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    gender = serializers.ChoiceField(choices=User.Gender.choices)
    phone_number = serializers.CharField(max_length=20)
    email = serializers.EmailField(max_length=254)

    class Meta:
        model = User
        fields = [
            "first_name", "last_name", "gender", "date_of_birth", "phone_number",
            "email", "residence", "photo",
        ]

    def validate_date_of_birth(self, value):
        return check_birth(value)

    def validate_phone_number(self, value):
        return check_phone(value)

    def validate_photo(self, value):
        return check_photo(value)


class NewStudentSerializer(serializers.ModelSerializer):
    """Checks the "Add student" form. The view does the saving."""

    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    admission_number = serializers.CharField(max_length=20)
    gender = serializers.ChoiceField(choices=User.Gender.choices)
    # The class is optional: a student can be enrolled later
    school_class = serializers.PrimaryKeyRelatedField(
        queryset=SchoolClass.objects.all(), required=False
    )
    academic_year = serializers.PrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(), required=False
    )
    # A list sent as JSON text, because the form also carries a photo
    guardians = serializers.JSONField(required=False, default=list)

    class Meta:
        model = User
        fields = [
            "first_name", "last_name", "admission_number", "gender",
            "date_of_birth", "phone_number", "residence", "photo",
            "school_class", "academic_year", "guardians",
        ]

    def validate_admission_number(self, value):
        others = User.objects.filter(admission_number__iexact=value)
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if value and others.exists():
            raise serializers.ValidationError(
                "Another student already has this admission number."
            )
        return value

    def validate_date_of_birth(self, value):
        return check_birth(value)

    def validate_phone_number(self, value):
        return check_phone(value)

    def validate_photo(self, value):
        return check_photo(value)

    def validate_guardians(self, value):
        guardians = GuardianSerializer(data=value, many=True)
        guardians.is_valid(raise_exception=True)
        return guardians.validated_data

    def validate(self, attrs):
        if attrs.get("school_class") and not attrs.get("academic_year"):
            raise serializers.ValidationError(
                {"academic_year": "Choose the year for this class."}
            )
        return attrs


class EditStudentSerializer(NewStudentSerializer):
    """What an administrator can change on a student's page. The view passes the
    academic year that a new class is for."""

    academic_year = None

    class Meta:
        model = User
        fields = [
            "first_name", "last_name", "admission_number", "gender",
            "date_of_birth", "phone_number", "residence", "photo",
            "school_class", "guardians",
        ]

    def validate(self, attrs):
        return attrs

    @transaction.atomic
    def update(self, instance, validated_data):
        guardians = validated_data.pop("guardians", None)
        school_class = validated_data.pop("school_class", None)
        year = validated_data.pop("academic_year", None)
        student = super().update(instance, validated_data)
        if guardians is not None:
            student.guardians.all().delete()
            Guardian.objects.bulk_create(
                Guardian(student=student, **guardian) for guardian in guardians
            )
        if school_class:
            # The same enrollment moves, so its attendance and marks come along
            Enrollment.objects.update_or_create(
                student=student,
                academic_year=year,
                defaults={"school_class": school_class},
            )
        return student
