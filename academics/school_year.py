"""School years and their terms: which one it is now, and changing their dates."""
from django.db import transaction
from rest_framework import serializers

from .models import AcademicYear, Attendance, Examination, Lesson, Term

TERMS = [Term.TermName.TERM_1, Term.TermName.TERM_2, Term.TermName.TERM_3]


def _latest_started(items, today):
    """The one going on now. In a break it is the one that ended last."""
    return (
        items.filter(start_date__lte=today).order_by("-start_date").first()
        or items.order_by("start_date").first()
    )


def current_academic_year(today):
    return _latest_started(AcademicYear.objects.all(), today)


def current_term(today):
    return _latest_started(Term.objects.select_related("academic_year"), today)


def _is_empty(year):
    """Deleting a year deletes everything in it, so only an empty one may go."""
    return not (
        year.enrollments.exists()
        or year.leavers.exists()
        or Lesson.objects.filter(term__academic_year=year).exists()
        or Examination.objects.filter(term__academic_year=year).exists()
    )


def describe_year(year):
    """What the Academic years page shows about one year."""
    return {
        "id": year.pk,
        "year": year.year,
        "start_date": year.start_date,
        "end_date": year.end_date,
        "terms": [
            {"name": term.name, "start_date": term.start_date, "end_date": term.end_date}
            for term in year.terms.order_by("name")
        ],
        "students": year.enrollments.count(),
        # The page warns when new dates leave some of these outside every term
        "attendance_days": Attendance.objects.filter(enrollment__academic_year=year)
        .order_by("date")
        .values_list("date", flat=True)
        .distinct(),
        "can_delete": _is_empty(year),
    }


def delete_year(pk):
    """Returns False when there is something in the year."""
    with transaction.atomic():
        # Locked, so nobody can be enrolled in it between the check and the end
        year = AcademicYear.objects.select_for_update().filter(pk=pk).first()
        if year and not _is_empty(year):
            return False
        if year:
            year.delete()
    return True


class DatesSerializer(serializers.Serializer):
    start_date = serializers.DateField()
    end_date = serializers.DateField()


class SchoolYearSerializer(DatesSerializer):
    """A year with its three terms, which are always saved together."""

    year = serializers.IntegerField(min_value=2000, max_value=2100)
    terms = DatesSerializer(many=True)

    # The page has the same rules in features/years/yearDates.js, next to the fields
    def validate(self, data):
        others = AcademicYear.objects.all()
        if self.instance:
            others = others.exclude(pk=self.instance.pk)

        start, end, terms = data["start_date"], data["end_date"], data["terms"]
        if others.filter(year=data["year"]).exists():
            raise serializers.ValidationError(f"{data['year']} is already here")
        if end <= start:
            raise serializers.ValidationError("The year ends before it starts")
        if start.year != data["year"]:
            raise serializers.ValidationError(f"The year should start in {data['year']}")
        overlap = others.filter(start_date__lte=end, end_date__gte=start).first()
        if overlap:
            raise serializers.ValidationError(f"The dates overlap {overlap.year}")

        if len(terms) != len(TERMS):
            raise serializers.ValidationError("Add the dates of all three terms")
        for number, term in enumerate(terms, 1):
            if term["end_date"] <= term["start_date"]:
                raise serializers.ValidationError(f"Term {number} ends before it starts")
            if term["start_date"] < start or term["end_date"] > end:
                raise serializers.ValidationError(f"Term {number} is outside the year")
        for number in range(1, len(terms)):
            if terms[number]["start_date"] <= terms[number - 1]["end_date"]:
                raise serializers.ValidationError(
                    f"Term {number + 1} should start after Term {number} ends"
                )
        return data

    def save(self):
        data = self.validated_data
        with transaction.atomic():
            year = self.instance or AcademicYear()
            year.year = data["year"]
            year.start_date, year.end_date = data["start_date"], data["end_date"]
            year.save()
            # Changed and never replaced: lessons and exams belong to a term
            for name, dates in zip(TERMS, data["terms"]):
                Term.objects.update_or_create(academic_year=year, name=name, defaults=dates)
        return year
