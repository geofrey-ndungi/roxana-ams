"""Limits wrong passwords, so nobody can keep guessing."""
import hashlib

from django.contrib.auth.backends import ModelBackend
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from rest_framework import status
from rest_framework.exceptions import APIException, AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User

# How long the wrong tries are remembered
WAIT = 15 * 60

# Wrong tries at signing in before a wait
SAME_PERSON = 10  # one account, from one address
# A whole school often shares one internet address, so this one is high
SAME_ADDRESS = 100  # any accounts, from one address
SAME_ACCOUNT = 50  # one account, from every address together


class TooManyTries(APIException):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    default_detail = "Too many wrong tries. Try again in 15 minutes"
    default_code = "too_many_tries"


def count_try(key):
    """Counts before checking, so many tries at the same moment can't slip by."""
    cache.add(key, 0, WAIT)
    try:
        return cache.incr(key)
    except ValueError:  # the wait ended between the two lines above
        cache.set(key, 1, WAIT)
        return 1


def _forget_try(key):
    try:
        cache.decr(key)
    except ValueError:  # the wait ended meanwhile
        pass


class LimitedBackend(ModelBackend):
    """Checks usernames and passwords for the app and for the Django admin site."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        if request is None or username is None or password is None:
            return super().authenticate(request, username, password, **kwargs)

        # MySQL finds "amani" for "AMANI" and "ámani" too. Counting for the account
        # it finds stops other spellings from getting tries of their own.
        account = User.objects.filter(username=username).values_list("pk", flat=True).first()
        if account is None:
            account = hashlib.sha256(username.encode()).hexdigest()
        address = request.META.get("REMOTE_ADDR", "")

        person_key = f"login-tries:{account}:{address}"
        shared = [
            (f"login-tries-address:{address}", SAME_ADDRESS),
            (f"login-tries-account:{account}", SAME_ACCOUNT),
        ]
        # In this order, and stopping at the first: someone who is already waiting
        # must not use up the tries of everybody else.
        for key, limit in [(person_key, SAME_PERSON), *shared]:
            if count_try(key) > limit:
                request.too_many_tries = True
                raise PermissionDenied

        user = super().authenticate(request, username, password, **kwargs)
        if user:
            cache.delete(person_key)
            for key, _ in shared:
                _forget_try(key)
        return user


class LoginSerializer(TokenObtainPairSerializer):
    """The app's login, which says so when someone has to wait."""

    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except AuthenticationFailed:
            if getattr(self.context["request"], "too_many_tries", False):
                raise TooManyTries()
            raise
