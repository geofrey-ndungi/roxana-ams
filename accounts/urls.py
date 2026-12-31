from django.urls import path
from .passwords import ChangePasswordView
from .views import MeView

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("me/password/", ChangePasswordView.as_view(), name="change-password"),
]