from django.db.models import Case, IntegerField, Q, Value, When
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.photos import photo_url

from .models import Enrollment, ExaminationMark, SchoolClass
from .school_year import current_academic_year
from .subject_teachers import name_of


def match_name_terms(queryset, query):
    """Every word is somewhere in the name. Names that start with one come first."""
    starts = Q()
    for term in query.split():
        queryset = queryset.filter(
            Q(first_name__icontains=term)
            | Q(last_name__icontains=term)
            | Q(username__icontains=term)
        )
        starts |= Q(first_name__istartswith=term) | Q(last_name__istartswith=term)
    return queryset.annotate(
        rank=Case(When(starts, then=Value(0)), default=Value(1), output_field=IntegerField())
    ).order_by("rank", "first_name", "last_name", "username")


def teachers_classes(teacher, academic_year):
    """Their own class and the ones they teach a subject in, as on the Subjects page."""
    lessons = Q(lessons__teacher=teacher)
    if academic_year:
        lessons &= Q(lessons__term__academic_year=academic_year)
    return SchoolClass.objects.filter(
        Q(class_teacher=teacher) | Q(subjects_taken__teacher=teacher) | lessons
    )


def latest_results(teacher, student_ids):
    """{student: (exam, enrollment)}: the last released results that the teacher may
    see of each one, which is the page that opens for them."""
    latest = {}
    rows = (
        ExaminationMark.objects.filter(
            Q(examination_subject__teacher=teacher)
            | Q(examination_subject__examination__school_class__class_teacher=teacher),
            enrollment__student__in=student_ids,
            examination_subject__examination__released_at__isnull=False,
        )
        .order_by(
            "-examination_subject__examination__term__start_date",
            "-examination_subject__examination__created_at",
        )
        .values_list(
            "enrollment__student_id", "examination_subject__examination_id", "enrollment_id"
        )
    )
    for student_id, exam_id, enrollment_id in rows:
        latest.setdefault(student_id, (exam_id, enrollment_id))
    return latest


class WorkspaceSearchView(APIView):
    permission_classes = [IsAuthenticated]
    result_limit = 6

    def get(self, request):
        user = request.user
        if user.role not in ("ADMIN", "TEACHER"):
            return Response(
                {"detail": "Search is only available to teachers and administrators."},
                status=403,
            )

        query = request.query_params.get("q", "").strip()[:100]
        if not query:
            return Response({"students": [], "teachers": [], "classes": []})
        return Response(
            {
                "students": self.students(request, query),
                "teachers": self.teachers(request, query) if user.role == "ADMIN" else [],
                "classes": self.classes(query) if user.role == "ADMIN" else [],
            }
        )

    def students(self, request, query):
        user = request.user
        academic_year = current_academic_year(timezone.localdate())
        enrollments = Enrollment.objects.filter(student__is_active=True)
        if academic_year:
            enrollments = enrollments.filter(academic_year=academic_year)

        found = User.objects.filter(role="STUDENT", is_active=True)
        if user.role == "TEACHER":
            enrollments = enrollments.filter(
                school_class__in=teachers_classes(user, academic_year)
            )
            found = found.filter(pk__in=enrollments.values("student_id"))

        students = list(match_name_terms(found, query)[: self.result_limit])
        ids = [student.pk for student in students]
        classes = {
            row.student_id: row.school_class
            for row in enrollments.filter(student__in=ids).select_related("school_class")
        }
        latest = latest_results(user, ids) if user.role == "TEACHER" else {}

        rows = []
        for student in students:
            school_class = classes.get(student.pk)
            row = {
                "id": student.pk,
                "name": name_of(student),
                "photo": photo_url(request, student),
                "class_name": school_class.name if school_class else None,
            }
            if user.role == "TEACHER":
                # Only the admin has a page for each student
                exam_id, enrollment_id = latest.get(student.pk, (None, None))
                row["examination"] = exam_id
                row["enrollment"] = enrollment_id
                row["in_own_class"] = school_class.class_teacher_id == user.pk
            rows.append(row)
        return rows

    def teachers(self, request, query):
        found = User.objects.filter(role="TEACHER", is_active=True)
        return [
            {
                "id": teacher.pk,
                "name": name_of(teacher),
                "photo": photo_url(request, teacher),
            }
            for teacher in match_name_terms(found, query)[: self.result_limit]
        ]

    def classes(self, query):
        found = SchoolClass.objects.all()
        for term in query.split():
            # The start of a word, or an "a" would find every "Grade"
            found = found.filter(Q(name__istartswith=term) | Q(name__icontains=f" {term}"))
        return [
            {"id": school_class.pk, "name": school_class.name}
            for school_class in found.order_by("name")[: self.result_limit]
        ]
