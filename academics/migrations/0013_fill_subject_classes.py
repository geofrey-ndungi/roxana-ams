from collections import Counter, defaultdict

from django.db import migrations


def fill(apps, schema_editor):
    """Takes the classes and teachers from the timetable, the newest term of each."""
    Lesson = apps.get_model("academics", "Lesson")
    SubjectClass = apps.get_model("academics", "SubjectClass")
    terms = defaultdict(dict)  # {(subject, class): {term start: teachers}}
    for subject, school_class, start, teacher in Lesson.objects.order_by("pk").values_list(
        "subject_id", "school_class_id", "term__start_date", "teacher_id"
    ):
        by_term = terms[(subject, school_class)]
        by_term.setdefault(start, Counter())[teacher] += 1
    SubjectClass.objects.bulk_create(
        SubjectClass(
            subject_id=subject,
            school_class_id=school_class,
            teacher_id=by_term[max(by_term)].most_common(1)[0][0],
        )
        for (subject, school_class), by_term in terms.items()
    )


class Migration(migrations.Migration):

    dependencies = [
        ("academics", "0012_subject_classes"),
    ]

    operations = [
        migrations.RunPython(fill, migrations.RunPython.noop),
    ]
