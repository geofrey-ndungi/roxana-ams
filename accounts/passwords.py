"""Changing your own password."""
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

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

        key = f"password-tries:{request.user.pk}"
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
