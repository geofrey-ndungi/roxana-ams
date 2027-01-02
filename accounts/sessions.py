"""Keeps a list of the devices that are signed in, and lets people sign them out.

Every device has a row in the Session table, and its tokens carry the id of that
row. Without the row the tokens don't work, so deleting it signs the device out.

Django loads this file before its API views, so the views are in views.py.
"""
import re
from datetime import timedelta

from django.contrib.auth.models import update_last_login
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed as LoginFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken
from rest_framework_simplejwt.serializers import (
    TokenObtainSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password

from .models import Session, User
from .tries import TooManyTries

# Where the tokens keep the id of their row
CLAIM = "session"

# last_seen is saved this often at most, and not on every request
SAVE_EVERY = timedelta(minutes=2)

# What browsers say about themselves. The first match wins, so the order matters:
# Edge also says "Chrome", and Chrome also says "Safari".
DEVICES = [
    ("iPhone", "iPhone"),
    ("iPad", "iPad"),
    ("Android.*Mobile", "Android phone"),
    ("Android", "Android tablet"),
    ("Windows", "Windows computer"),
    ("CrOS", "Chromebook"),
    ("Macintosh", "Mac"),
    ("Linux", "Linux computer"),
]
BROWSERS = [
    ("Edg", "Edge"),
    ("OPR/", "Opera"),
    ("SamsungBrowser", "Samsung Internet"),
    ("Firefox|FxiOS", "Firefox"),
    ("Chrome|CriOS", "Chrome"),
    ("Safari", "Safari"),
]


def _first_match(options, text, otherwise):
    return next((name for sign, name in options if re.search(sign, text)), otherwise)


def _oldest():
    """The tokens of a device last seen before this moment have run out."""
    return timezone.now() - api_settings.REFRESH_TOKEN_LIFETIME


def sessions_in_use():
    return Session.objects.filter(last_seen__gt=_oldest())


def start_session(user, request):
    """Signs this device in. Returns its two tokens."""
    Session.objects.filter(last_seen__lte=_oldest()).delete()

    browser = request.META.get("HTTP_USER_AGENT", "")[:500]
    session = Session.objects.create(
        user=user,
        device=_first_match(DEVICES, browser, "Unknown device"),
        browser=_first_match(BROWSERS, browser, "Unknown browser"),
    )
    refresh = RefreshToken.for_user(user)
    refresh[CLAIM] = str(session.pk)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def _check_session(token, user):
    if CLAIM not in token:  # from before this list existed
        raise InvalidToken()
    session = Session.objects.filter(pk=token[CLAIM], user=user).first()
    if session is None:
        raise AuthenticationFailed("This device was signed out.", code="session_ended")
    return session


class SessionAuthentication(JWTAuthentication):
    """Who is asking, for every request to the API."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        session = _check_session(validated_token, user)
        now = timezone.now()
        if now - session.last_seen > SAVE_EVERY:
            # update() and not save(), which would bring back a row deleted just now
            Session.objects.filter(pk=session.pk).update(last_seen=now)
        return user


class LoginSerializer(TokenObtainSerializer):
    """POST /api/token/"""

    def validate(self, attrs):
        request = self.context["request"]
        try:
            super().validate(attrs)
        except LoginFailed:
            if getattr(request, "too_many_tries", False):
                raise TooManyTries()
            raise
        update_last_login(None, self.user)  # Django only does it for its own login page
        return start_session(self.user, request)


class CheckedTokenRefreshSerializer(TokenRefreshSerializer):
    """POST /api/token/refresh/

    The library doesn't check any of this for refresh tokens. Without it, a device
    that was signed out would keep getting access tokens that don't work, and never
    see the login page.
    """

    def validate(self, attrs):
        token = self.token_class(attrs["refresh"])
        user = User.objects.filter(pk=token.get(api_settings.USER_ID_CLAIM)).first()
        made_with = token.get(api_settings.REVOKE_TOKEN_CLAIM)
        if user is None or made_with is None:
            raise InvalidToken()
        if made_with != get_md5_hash_password(user.password):
            raise AuthenticationFailed("The password was changed.", code="password_changed")
        _check_session(token, user)
        return super().validate(attrs)
