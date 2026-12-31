"""Changing your own password, and ending the logins made with the old one."""
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password

from .models import User

# This many wrong current passwords, then a wait before the next try
MAX_TRIES = 5
WAIT = 15 * 60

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


def _count_try(user):
    """Counts before checking, so many tries at the same moment can't slip by."""
    key = f"password-tries:{user.pk}"
    cache.add(key, 0, WAIT)
    try:
        return key, cache.incr(key)
    except ValueError:  # the wait ended between the two lines above
        cache.set(key, 1, WAIT)
        return key, 1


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

        key, tries = _count_try(request.user)
        if tries > MAX_TRIES:
            return Response(
                {"detail": "Too many wrong tries. Try again in 15 minutes"},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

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

        # Every older token stopped working just now, so this device needs new ones
        refresh = RefreshToken.for_user(user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


class CheckedTokenRefreshSerializer(TokenRefreshSerializer):
    """Refuses a refresh token from before the last password change.

    CHECK_REVOKE_TOKEN only looks at access tokens. Without this, another device
    would keep getting access tokens that don't work, and never see the login page.
    """

    def validate(self, attrs):
        token = self.token_class(attrs["refresh"])
        user = User.objects.filter(pk=token.get(api_settings.USER_ID_CLAIM)).first()
        made_with = token.get(api_settings.REVOKE_TOKEN_CLAIM)
        if user is None or made_with is None:
            raise InvalidToken()
        if made_with != get_md5_hash_password(user.password):
            raise AuthenticationFailed("The password was changed.", code="password_changed")
        return super().validate(attrs)
