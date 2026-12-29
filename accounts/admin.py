
from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin, UserAdmin
from django.contrib.auth.models import Group
from unfold.admin import ModelAdmin, TabularInline
from unfold.decorators import display
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm
from .models import User , Guardian


# below : It puts a small guardians table right on the 
# user's page. It will appear for every user, but 
# you only need to fill it in for students.

class GuardianInline(TabularInline): 
    model = Guardian
    extra = 1


class CustomUserAdmin(UserAdmin, ModelAdmin):
    model = User
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm
    list_display = ["person", "email", "role", "is_staff", "is_active"]
    list_filter = ["role", "is_staff", "is_active"]
    search_fields = [*UserAdmin.search_fields, "admission_number"]
    fieldsets = UserAdmin.fieldsets + (
        ("Role Info", {"fields": ("role", "phone_number", "photo")}),
        ("Student Info", {"fields": ("admission_number", "gender", "residence", "date_of_birth")}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Role Info", {"fields": ("role", "phone_number", "photo")}),
        ("Student Info", {"fields": ("admission_number", "gender", "residence", "date_of_birth")}),
    )
    inlines = [GuardianInline]

    @display(description="Name", header=True, ordering="first_name")
    def person(self, user):
        """The name over the username, with the photo or the initials."""
        name = user.get_full_name() or user.username
        photo = {"path": user.photo.url, "width": 32, "height": 32} if user.photo else None
        initials = f"{user.first_name[:1]}{user.last_name[:1]}" or user.username[:1]
        return [name, user.username, initials, photo]


admin.site.register(User, CustomUserAdmin)

admin.site.unregister(Group)


@admin.register(Group)
class CustomGroupAdmin(GroupAdmin, ModelAdmin):
    pass
