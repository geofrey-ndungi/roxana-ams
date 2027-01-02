"""Profile photos. Nobody can open one without signing in.

photo_url() makes an address with a code for the person who asked. The app opens it
with their login, so it doesn't work for anyone else, and changing the number in it
doesn't show somebody else's photo.

The files are in media/. A web server must not hand out that folder by itself.
"""
import mimetypes

from django.core.files.storage import default_storage
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils.cache import get_conditional_response
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework.views import APIView

from .models import User


def _code(viewer, owner):
    # With the file name in it, the address changes when the photo changes
    text = f"{viewer.pk}:{owner.pk}:{owner.photo.name}"
    return salted_hmac("accounts.photos", text, algorithm="sha256").hexdigest()


def photo_url(request, owner):
    """Where the person who asks can open this photo. None when there is no photo."""
    if not owner.photo:
        return None
    address = reverse("photo", args=[owner.pk])
    return request.build_absolute_uri(f"{address}?code={_code(request.user, owner)}")


def _send(request, name):
    try:
        opened = default_storage.open(name)
    except (OSError, ValueError) as error:
        raise Http404 from error
    changed = default_storage.get_modified_time(name).timestamp()
    etag = f'"{changed}-{opened.size}"'
    # When the browser already has this photo, it is not sent again
    response = get_conditional_response(request, etag=etag)
    if response is None or response.status_code != 304:
        kind = mimetypes.guess_type(name)[0] or "application/octet-stream"
        response = FileResponse(opened, content_type=kind)
        response["ETag"] = etag
    else:
        opened.close()
    # The browser may keep it, but has to ask here every time before it shows it
    response["Cache-Control"] = "private, no-cache"
    return response


class PhotoView(APIView):
    """GET ?code= an address from photo_url()."""

    def get(self, request, pk):
        owner = get_object_or_404(User, pk=pk)
        code = request.query_params.get("code", "")
        if not owner.photo or not constant_time_compare(code, _code(request.user, owner)):
            raise Http404
        return _send(request, owner.photo.name)


def admin_photo(request, path):
    """/media/…, for the Django admin. It signs people in with a cookie, not a token."""
    user = request.user
    if not (user.is_active and user.is_staff):
        raise Http404
    if not user.has_perm("accounts.view_user") and path != user.photo.name:
        raise Http404
    return _send(request, path)
