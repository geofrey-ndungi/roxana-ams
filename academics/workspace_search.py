from django.db.models import Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from .models import AcademicYear, Enrollment, SchoolClass


def match_name_terms(queryset, query):
    for term in query.split():
        queryset = queryset.filter(
            Q(first_name__icontains=term)
            | Q(last_name__icontains=term)
            | Q(username__icontains=term)
        )
    return queryset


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
        results = {"students": [], "teachers": [], "classes": []}
        if len(query) < 2:
            return Response(results)

        academic_year = (
            AcademicYear.objects.filter(is_active=True).order_by("-year").first()
            or AcademicYear.objects.order_by("-year").first()
        )
        enrollments = Enrollment.objects.select_related("school_class")
        if academic_year:
            enrollments = enrollments.filter(academic_year=academic_year)

        student_query = User.objects.filter(role="STUDENT", is_active=True)
        if user.role == "TEACHER":
            class_teacher_scope = Q(school_class__class_teacher=user)
            taught_class_scope = Q(school_class__lessons__teacher=user)
            if academic_year:
                taught_class_scope &= Q(
                    school_class__lessons__term__academic_year=academic_year
                )
            enrollments = enrollments.filter(
                class_teacher_scope | taught_class_scope
            ).distinct()
            student_query = student_query.filter(
                pk__in=enrollments.values("student_id")
            )

        students = list(
            match_name_terms(student_query, query)
            .order_by("last_name", "first_name", "username")[: self.result_limit]
        )
        student_ids = [student.pk for student in students]
        student_classes = {}
        for student_id, class_name in enrollments.filter(
            student_id__in=student_ids
        ).values_list("student_id", "school_class__name"):
            student_classes.setdefault(student_id, class_name)

        results["students"] = [
            {
                "id": student.pk,
                "name": student.get_full_name() or student.username,
                "class_name": student_classes.get(student.pk),
            }
            for student in students
        ]

        if user.role == "ADMIN":
            teachers = list(
                match_name_terms(
                    User.objects.filter(role="TEACHER", is_active=True), query
                )
                .order_by("last_name", "first_name", "username")[: self.result_limit]
            )
            results["teachers"] = [
                {
                    "id": teacher.pk,
                    "name": teacher.get_full_name() or teacher.username,
                }
                for teacher in teachers
            ]

            school_classes = SchoolClass.objects.all()
            for term in query.split():
                school_classes = school_classes.filter(name__icontains=term)
            school_classes = school_classes.select_related("class_teacher").order_by(
                "name"
            )[: self.result_limit]
            results["classes"] = [
                {
                    "id": school_class.pk,
                    "name": school_class.name,
                    "class_teacher_name": (
                        school_class.class_teacher.get_full_name()
                        or school_class.class_teacher.username
                        if school_class.class_teacher
                        else None
                    ),
                }
                for school_class in school_classes
            ]

        return Response(results)
