"""Adding a teacher, with the class they are in charge of and what they teach."""
from django.db import transaction
from rest_framework import serializers

from accounts.logins import make_password, make_username
from accounts.models import User

from .models import SchoolClass, Subject, SubjectClass
from .serializers import EditTeacherSerializer
from .subject_teachers import SubjectError, name_of, set_teacher


class TaughtClassSerializer(serializers.Serializer):
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all())
    school_class = serializers.PrimaryKeyRelatedField(queryset=SchoolClass.objects.all())


class NewTeacherSerializer(EditTeacherSerializer):
    """Checks the "New teacher" form."""

    class_teacher_of = serializers.PrimaryKeyRelatedField(
        queryset=SchoolClass.objects.all(), required=False
    )
    # A list sent as JSON text, because the form also carries a photo
    teaches = serializers.JSONField(required=False, default=list)

    class Meta(EditTeacherSerializer.Meta):
        fields = [*EditTeacherSerializer.Meta.fields, "class_teacher_of", "teaches"]

    def validate_teaches(self, value):
        rows = TaughtClassSerializer(data=value, many=True)
        rows.is_valid(raise_exception=True)
        return rows.validated_data


def _works_here(teacher):
    return bool(teacher and teacher.is_active and teacher.role == "TEACHER")


@transaction.atomic
def add_teacher(details):
    """Returns the teacher and their password, which nobody can read later.
    Nobody is replaced: SubjectError when a class already has a teacher, which can
    only happen when someone else just chose one, or when lessons clash."""
    details = dict(details)
    school_class = details.pop("class_teacher_of", None)
    teaches = details.pop("teaches")
    password = make_password()
    teacher = User.objects.create_user(
        username=make_username(details["first_name"], details["last_name"], "teacher"),
        password=password,
        role="TEACHER",
        **details,
    )
    if school_class:
        if _works_here(school_class.class_teacher):
            raise SubjectError(
                f"{name_of(school_class.class_teacher)} is the class teacher of "
                f"{school_class.name}"
            )
        school_class.class_teacher = teacher
        school_class.save(update_fields=["class_teacher"])
    for row in teaches:
        # A class that didn't take the subject yet takes it from now on
        link, _ = SubjectClass.objects.get_or_create(**row)
        if _works_here(link.teacher) and link.teacher != teacher:
            raise SubjectError(
                f"{name_of(link.teacher)} teaches {link.subject.name} in "
                f"{link.school_class.name}"
            )
        set_teacher(link, teacher)
    return teacher, password
