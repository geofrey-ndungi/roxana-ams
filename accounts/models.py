import uuid

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.conf import settings
from django.utils import timezone




# Create your models here.
class User(AbstractUser):
    class Gender(models.TextChoices):
            MALE = "MALE", "Male"
            FEMALE = "FEMALE", "Female"

            
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        TEACHER = "TEACHER", "Teacher"
        STUDENT = "STUDENT", "Student"

    class Language(models.TextChoices):
        ENGLISH = "en", "English"
        KISWAHILI = "sw", "Kiswahili"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STUDENT, #  Default is STUDENT since most users created via public-facing
    )
    phone_number = models.CharField(max_length=20, blank=True, null=True)
    photo = models.ImageField(upload_to="photos/", blank=True, null=True)
    admission_number = models.CharField(
        max_length=20, 
        unique=True, 
        blank=True, 
        null=True
    )
    gender = models.CharField(max_length=10, choices=Gender.choices, blank=True)
    residence = models.CharField(max_length=255, blank=True)
    date_of_birth = models.DateField(blank=True, null=True)
    # The one they chose in the top bar
    language = models.CharField(
        max_length=2, choices=Language.choices, default=Language.ENGLISH
    )

    def __str__(self):
        return f"{self.username} ({self.role})"

    def save(self, *args, **kwargs):
        # Django keeps the new password here until it is saved
        has_new_password = self._password is not None and self.pk is not None
        super().save(*args, **kwargs)
        if has_new_password:
            self.device_sessions.all().delete()  # signs out every device

    @property
    def avatar_url(self):
        """The admin site shows this photo beside your name."""
        return self.photo.url if self.photo else None
    
    


class Guardian(models.Model):
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete= models.CASCADE,
        related_name= "guardians",
        limit_choices_to= {"role": "STUDENT"},

    )

    name = models.CharField(max_length=100)
    relationship = models.CharField(max_length=50)
    phone_number = models.CharField(max_length=20)
    email = models.EmailField(blank=True)

    def __str__(self):
        return f"{self.name} ({self.relationship}) - {self.student.username}"


class Session(models.Model):
    """One device that is signed in to the app. Deleting it signs the device out."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="device_sessions",
    )
    device = models.CharField(max_length=40)
    browser = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(default=timezone.now, db_index=True)

    def __str__(self):
        return f"{self.user.username}, {self.device}, {self.browser}"
