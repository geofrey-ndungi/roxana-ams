from rest_framework import status
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Session, User
from .sessions import CLAIM, sessions_in_use


class MeView(APIView):
    """Returns basic info about the currently logged-in user."""

    def get(self, request):
        user = request.user
        return Response({
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
        })

    def patch(self, request):
        """{language}: the one to show the app in, on every device."""
        language = request.data.get("language")
        if language not in User.Language.values:
            return Response({"language": ["Choose English or Kiswahili."]}, status=400)
        request.user.language = language
        request.user.save(update_fields=["language"])
        return Response({"language": language})


class LogoutView(APIView):
    """POST {refresh}. Ends the login that this token belongs to.

    It works without an access token, because that one may have run out already.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            token = RefreshToken(request.data.get("refresh"))
        except TokenError:
            pass  # not a working login, so there is nothing to end
        else:
            Session.objects.filter(pk=token.get(CLAIM)).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SessionsView(APIView):
    """GET: your devices, this one first. DELETE: signs out all the others."""

    def get(self, request):
        sessions = sessions_in_use().filter(user=request.user).order_by("-last_seen")
        devices = [
            {
                "id": session.pk,
                "device": session.device,
                "browser": session.browser,
                "last_seen": session.last_seen,
                "is_this": str(session.pk) == request.auth[CLAIM],
            }
            for session in sessions
        ]
        return Response(sorted(devices, key=lambda device: not device["is_this"]))

    def delete(self, request):
        others = Session.objects.filter(user=request.user).exclude(pk=request.auth[CLAIM])
        others.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SessionView(APIView):
    """DELETE: signs out one of your own devices."""

    def delete(self, request, pk):
        get_object_or_404(Session, pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
