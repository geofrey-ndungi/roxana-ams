from pathlib import Path

from django.db import transaction
from django.http import FileResponse, Http404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .announcements import (
    can_manage,
    content_type,
    describe,
    file_problem,
    list_recipients,
    matching,
    sent_to,
    unread_by,
    visible_to,
)
from .models import Announcement, AnnouncementRead, SchoolClass
from .school_year import current_academic_year

PAGE = 50


class AnnouncementSerializer(serializers.ModelSerializer):
    """What the form sends. The sender and the year are filled in by the view."""

    classes = serializers.PrimaryKeyRelatedField(
        queryset=SchoolClass.objects.all(), many=True, required=False
    )
    remove_file = serializers.BooleanField(default=False, write_only=True)

    class Meta:
        model = Announcement
        fields = ["title", "text", "audience", "classes", "until", "file", "remove_file"]

    def validate_text(self, value):
        # Browsers send a form with other line ends than the ones typed
        return value.replace("\r\n", "\n")

    def validate_until(self, value):
        is_same = self.instance and self.instance.until == value
        if value and value < timezone.localdate() and not is_same:
            raise serializers.ValidationError("Choose today or a later day")
        return value

    def validate_file(self, value):
        if value:
            # The file is saved under another name
            name = Path(value.name)
            self.original_name = name.stem[: 255 - len(name.suffix)] + name.suffix
            problem = file_problem(value)
            if problem:
                raise serializers.ValidationError(problem)
        return value

    def validate(self, attrs):
        if self.instance:
            # Someone may have read it already, so it stays with the same people
            attrs.pop("audience", None)
            attrs.pop("classes", None)
            return attrs

        user = self.context["user"]
        recipients = list_recipients(user)
        students = {item["id"]: item["students"] for item in recipients["classes"]}
        if user.role == "TEACHER" and (
            attrs["audience"] != Announcement.Audience.CLASSES
            or any(school_class.pk not in students for school_class in attrs.get("classes", []))
        ):
            raise serializers.ValidationError("You can only send to your own class")

        if attrs["audience"] != Announcement.Audience.CLASSES:
            attrs.pop("classes", None)
            count = {
                "TEACHERS": recipients["teachers"],
                "STUDENTS": recipients["students"],
                "EVERYONE": recipients["teachers"] + recipients["students"],
            }[attrs["audience"]]
            if not count:
                raise serializers.ValidationError("There is nobody to send it to yet")
            return attrs

        if not attrs.get("classes"):
            raise serializers.ValidationError("Choose a class")
        for school_class in attrs["classes"]:
            if not students.get(school_class.pk):
                raise serializers.ValidationError(f"{school_class.name} has no students yet")
        return attrs


def first_problem(errors):
    """The form shows one line, so the first message is enough."""
    problem = next(iter(errors.values()))
    while isinstance(problem, dict):
        problem = next(iter(problem.values()))
    return problem[0]


class AnnouncementViewSet(viewsets.GenericViewSet):
    """Administrators send to anyone, class teachers to their own class."""

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return visible_to(self.request.user)

    def _answer(self, pk, status=200):
        announcement = self.get_queryset().get(pk=pk)
        return Response(describe([announcement], self.request.user)[0], status=status)

    def _managed(self):
        announcement = self.get_object()
        if not can_manage(self.request.user, announcement):
            raise PermissionDenied("Only the sender can change this announcement")
        return announcement

    def list(self, request):
        """?skip=50 gives the ones after the first 50. ?take=2 gives only two.
        ?q=trip gives only the ones with that in them."""

        def number(name, otherwise):
            value = request.query_params.get(name, "")
            return int(value) if value.isdecimal() else otherwise

        skip = number("skip", 0)
        take = min(number("take", PAGE), PAGE)
        announcements = self.get_queryset()
        words = request.query_params.get("q", "").strip()
        if words:
            announcements = matching(announcements, words)
        found = list(announcements[skip : skip + take + 1])
        return Response(
            {"items": describe(found[:take], request.user), "more": len(found) > take}
        )

    def retrieve(self, request, pk=None):
        return self._answer(self.get_object().pk)

    def create(self, request):
        user = request.user
        if user.role not in ("ADMIN", "TEACHER"):
            raise PermissionDenied("Only administrators and class teachers can send")

        serializer = AnnouncementSerializer(data=request.data, context={"user": user})
        if not serializer.is_valid():
            return Response({"detail": first_problem(serializer.errors)}, status=400)
        data = serializer.validated_data
        data.pop("remove_file")
        with transaction.atomic():
            announcement = serializer.save(
                author=user,
                from_office=user.role == "ADMIN",
                academic_year=current_academic_year(timezone.localdate()),
                file_name=serializer.original_name if data.get("file") else "",
            )
        return self._answer(announcement.pk, status=201)

    def partial_update(self, request, pk=None):
        announcement = self._managed()
        old = {name: getattr(announcement, name) for name in ("title", "text")}
        old_file = announcement.file.name
        serializer = AnnouncementSerializer(
            announcement, data=request.data, partial=True, context={"user": request.user}
        )
        if not serializer.is_valid():
            return Response({"detail": first_problem(serializer.errors)}, status=400)
        data = serializer.validated_data

        changes = {}
        remove = data.pop("remove_file", False)
        if data.get("file"):
            changes["file_name"] = serializer.original_name
        elif remove:
            changes |= {"file": "", "file_name": ""}
        else:
            data.pop("file", None)
        if changes or any(data.get(name, value) != value for name, value in old.items()):
            changes["edited_at"] = timezone.now()
        saved = serializer.save(**changes)
        if old_file and saved.file.name != old_file:
            saved.file.storage.delete(old_file)
        return self._answer(announcement.pk)

    def destroy(self, request, pk=None):
        self._managed().delete()
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def pin(self, request, pk=None):
        """{"pinned": true}. The office has one on top, and so does each teacher."""
        announcement = self._managed()
        pinned = request.data.get("pinned") is True
        same_sender = Announcement.objects.filter(from_office=announcement.from_office)
        if not announcement.from_office:
            same_sender = same_sender.filter(author=announcement.author)
        with transaction.atomic():
            if pinned:
                same_sender.filter(pinned=True).update(pinned=False)
            Announcement.objects.filter(pk=announcement.pk).update(pinned=pinned)
        return self._answer(announcement.pk)

    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        if sent_to(request.user).filter(pk=pk).exists():
            # Two open tabs can send this at the same moment
            AnnouncementRead.objects.bulk_create(
                [AnnouncementRead(announcement_id=pk, user=request.user)],
                ignore_conflicts=True,
            )
        return Response(status=204)

    @action(detail=True)
    def file(self, request, pk=None):
        announcement = self.get_object()
        try:
            opened = announcement.file.open("rb")
        except (ValueError, FileNotFoundError) as error:
            raise Http404 from error
        response = FileResponse(
            opened,
            filename=announcement.file_name,
            content_type=content_type(announcement),
        )
        response["Cache-Control"] = "private, no-store"
        return response

    @action(detail=False)
    def recipients(self, request):
        if request.user.role not in ("ADMIN", "TEACHER"):
            raise PermissionDenied("Only administrators and class teachers can send")
        return Response(list_recipients(request.user))

    @action(detail=False)
    def unread(self, request):
        """Every open page asks for this once a minute, so it stays small."""
        unread = unread_by(request.user)
        latest = unread.values("id", "title", "text").first()
        if latest:
            latest["text"] = latest["text"][:200]
        return Response({"count": unread.count(), "latest": latest})
