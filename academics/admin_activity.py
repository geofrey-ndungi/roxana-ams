"""What an administrator did lately, for their own profile."""
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Announcement, Examination

MOST = 8


class IsAdmin(BasePermission):
    message = "Only administrators can see this."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "ADMIN"


def exams_of(user):
    """The exams they added. One exam has a row for each class, so those go together."""
    groups = {}
    rows = (
        Examination.objects.filter(created_by=user)
        .select_related("term__academic_year", "school_class")
        .order_by("-created_at")
    )
    for exam in rows:
        group = groups.setdefault(
            (exam.title, exam.term_id),
            {
                "kind": "exam",
                "id": exam.pk,
                "title": exam.title,
                "term_label": f"{exam.term.get_name_display()} {exam.term.academic_year.year}",
                "classes": [],
                "at": exam.created_at,
            },
        )
        group["classes"].append(exam.school_class.name)
    for group in groups.values():
        group["classes"].sort()
    return list(groups.values())


def announcements_of(user):
    return [
        {
            "kind": "announcement",
            "id": item.pk,
            "title": item.title,
            "audience": item.audience,
            "classes": [school_class.name for school_class in item.classes.all()],
            "at": item.created_at,
        }
        for item in Announcement.objects.filter(author=user).prefetch_related("classes")[:MOST]
    ]


class AdminActivityView(APIView):
    """GET: the last exams and announcements of the administrator who asks."""

    permission_classes = [IsAdmin]

    def get(self, request):
        items = exams_of(request.user) + announcements_of(request.user)
        items.sort(key=lambda item: item["at"], reverse=True)
        return Response(items[:MOST])
