"""Changing your own password, and the office giving someone a new one."""
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .logins import make_password
from .models import User
from .sessions import start_session
from .tries import TooManyTries, count_try

# This many wrong current passwords, then a wait before the next try
MAX_TRIES = 5

# Django's rules (AUTH_PASSWORD_VALIDATORS in settings.py), in shorter words
PROBLEMS = {
    "password_too_short": "Use at least 8 characters",
    "password_too_common": "That password is too easy to guess",
    "password_entirely_numeric": "Use some letters too, not only numbers",
    "password_too_similar": "That is too close to your name or username",
}


def _tries_key(user):
    return f"password-tries:{user.pk}"


class ChangePasswordSerializer(serializers.Serializer):
    # Spaces around it are dropped here because the login page does that too
    current = serializers.CharField(max_length=4096)
    new = serializers.CharField(max_length=128, trim_whitespace=False)


def _problem_with(new, current, user):
    if new != new.strip():
        # The login page drops these spaces, so this password would never work
        return "A password can’t start or end with a space"
    if new == current:
        return "Choose a password you’re not using now"
    try:
        validate_password(new, user)
    except ValidationError as error:
        first = error.error_list[0]
        return PROBLEMS.get(first.code, first.messages[0])
    return None


class ChangePasswordView(APIView):
    """POST {current, new}. Always for the person who is logged in, never another."""

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        current = serializer.validated_data["current"]
        new = serializer.validated_data["new"]

        key = _tries_key(request.user)
        if count_try(key) > MAX_TRIES:
            raise TooManyTries()

        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            # 400 and not 401: the frontend reads 401 as "the login has ended"
            if not user.check_password(current):
                return Response({"current": ["That isn’t your current password"]}, status=400)
            cache.delete(key)

            problem = _problem_with(new, current, user)
            if problem:
                return Response({"new": [problem]}, status=400)

            user.set_password(new)
            user.save(update_fields=["password"])

            # Saving it signed out every device, so this one is signed in again
            tokens = start_session(user, request)
        return Response(tokens)


class IsAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "ADMIN"


class ResetPasswordView(APIView):
    """POST: a new password for a teacher or a student who forgot theirs.

    It is made here and only in this answer: nobody can read it later. Another
    administrator can't be reset this way, so one stolen login can't take the rest.
    """

    permission_classes = [IsAdmin]

    def post(self, request, pk):
        password = make_password()
        with transaction.atomic():
            user = get_object_or_404(
                User.objects.select_for_update(),
                pk=pk,
                role__in=[User.Role.TEACHER, User.Role.STUDENT],
                is_staff=False,
                is_superuser=False,
                is_active=True,
            )
            user.set_password(password)
            user.save(update_fields=["password"])  # signs out every device
            # Who did it, for "Recent changes" in the Django admin
            LogEntry.objects.log_actions(
                request.user.pk, [user], CHANGE, "Reset the password."
            )
        cache.delete(_tries_key(user))
        return Response({"username": user.username, "password": password})
