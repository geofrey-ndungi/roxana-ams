from django.urls import path
from .passwords import ChangePasswordView, ResetPasswordView
from .photos import PhotoView
from .views import LogoutView, MeView, SessionsView, SessionView

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("me/password/", ChangePasswordView.as_view(), name="change-password"),
    path("users/<int:pk>/password/", ResetPasswordView.as_view(), name="reset-password"),
    path("photos/<int:pk>/", PhotoView.as_view(), name="photo"),
    path("me/sessions/", SessionsView.as_view(), name="sessions"),
    path("me/sessions/<uuid:pk>/", SessionView.as_view(), name="session"),
    path("logout/", LogoutView.as_view(), name="logout"),
]