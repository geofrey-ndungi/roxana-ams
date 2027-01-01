from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .models import SchoolClass, Subject
from .subject_teachers import SubjectError, describe_subjects, set_classes, set_teacher


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.role == "ADMIN")


class SubjectSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=40)
    classes = serializers.PrimaryKeyRelatedField(
        many=True, queryset=SchoolClass.objects.all(), allow_empty=False
    )

    class Meta:
        model = Subject
        fields = ["name", "classes"]

    def validate_name(self, name):
        same = Subject.objects.filter(name__iexact=name)
        if self.instance:
            same = same.exclude(pk=self.instance.pk)
        if same.exists():
            raise serializers.ValidationError("You already have this subject")
        return name


class SubjectViewSet(viewsets.GenericViewSet):
    """The Subjects page: the subjects, the classes that take them and their teachers."""

    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer
    permission_classes = [IsAdmin]

    def answer(self, subject, status=200):
        return Response(describe_subjects([subject])[0], status=status)

    def list(self, request):
        return Response(describe_subjects(self.get_queryset()))

    def retrieve(self, request, pk=None):
        return self.answer(self.get_object())

    def create(self, request):
        return self.store(Subject(), request.data, status=201)

    def partial_update(self, request, pk=None):
        return self.store(self.get_object(), request.data)

    def store(self, subject, data, status=200):
        serializer = SubjectSerializer(subject if subject.pk else None, data=data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                subject.name = serializer.validated_data["name"]
                subject.save()
                set_classes(subject, serializer.validated_data["classes"])
        except SubjectError as error:
            return Response({"detail": str(error)}, status=400)
        return self.answer(subject, status)

    def destroy(self, request, pk=None):
        subject = self.get_object()
        reason = describe_subjects([subject])[0]["kept_by"]
        if reason:
            return Response({"detail": reason}, status=400)
        subject.delete()
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def teacher(self, request, pk=None):
        """POST {school_class, teacher}: who teaches it in that class. null for nobody."""
        subject = self.get_object()
        try:
            link = get_object_or_404(
                subject.taught_in, school_class=request.data.get("school_class")
            )
            chosen = request.data.get("teacher")
            teacher = chosen and get_object_or_404(
                get_user_model(), pk=chosen, role="TEACHER", is_active=True
            )
            set_teacher(link, teacher or None)
        except (ValueError, TypeError):
            return Response({"detail": "Choose a class and a teacher"}, status=400)
        except SubjectError as error:
            return Response({"detail": str(error)}, status=400)
        return self.answer(subject)
