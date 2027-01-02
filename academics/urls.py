from rest_framework.routers import DefaultRouter
from django.urls import path
from .views import (AcademicYearViewSet, 
                    TermViewSet,
                    SchoolClassViewSet,
                    EnrollmentViewSet,
                    AttendanceViewSet,
                    MyProfileView,
                    AdminStudentProfileView,
                    TeacherDashboardView,
                    AdminDashboardView,
                    StudentDirectoryView,
                    PeriodViewSet, LessonViewSet,
                    TeacherListView, 
                    TeacherDetailView,
                    MyTimetableView,
)
from .examination_views import (
    ExaminationAnalyticsView,
    ExaminationDetailView,
    ExaminationListCreateView,
    ExaminationReleaseView,
    ExaminationResultsView,
    ExaminationSubjectListView,
    ExaminationSubjectMarksView,
    ExaminationSubjectReopenView,
    ExaminationSubjectSubmitView,
)
from .attendance_views import AdminAttendanceView, AdminClassAttendanceView
from .announcement_views import AnnouncementViewSet
from .school_analytics import SchoolAnalyticsView
from .report_cards import ReportCardsView, ReportCommentView
from .admin_activity import AdminActivityView
from .student_dashboard import StudentDashboardView
from .student_records import StudentAttendanceView, StudentReportCardsView
from .subject_views import SubjectViewSet
from .teacher_analytics import TeacherAnalyticsView
from .transcripts import TranscriptReleaseView, TranscriptView
from .workspace_search import WorkspaceSearchView



router = DefaultRouter()
router.register(r"academic-years", AcademicYearViewSet)
router.register(r"subjects", SubjectViewSet)
router.register(r"terms", TermViewSet)
router.register(r"school-classes", SchoolClassViewSet)
router.register(r"enrollments", EnrollmentViewSet)
router.register(r"attendance", AttendanceViewSet)
router.register(r"periods", PeriodViewSet)
router.register(r"lessons", LessonViewSet)
router.register(r"announcements", AnnouncementViewSet, basename="announcement")
urlpatterns = router.urls + [
    path("students/", StudentDirectoryView.as_view(), name="student-directory"),
    path("workspace-search/", WorkspaceSearchView.as_view(), name="workspace-search"),
    path("examinations/", ExaminationListCreateView.as_view(), name="examinations"),
    path(
        "examinations/<int:pk>/",
        ExaminationDetailView.as_view(),
        name="examination-detail",
    ),
    path(
        "examinations/<int:pk>/release/",
        ExaminationReleaseView.as_view(),
        name="examination-release",
    ),
    path(
        "examination-subjects/",
        ExaminationSubjectListView.as_view(),
        name="examination-subjects",
    ),
    path(
        "examination-subjects/<int:pk>/marks/",
        ExaminationSubjectMarksView.as_view(),
        name="examination-subject-marks",
    ),
    path(
        "examination-subjects/<int:pk>/submit/",
        ExaminationSubjectSubmitView.as_view(),
        name="examination-subject-submit",
    ),
    path(
        "examination-subjects/<int:pk>/reopen/",
        ExaminationSubjectReopenView.as_view(),
        name="examination-subject-reopen",
    ),
    path(
        "report-cards/<int:pk>/",
        ReportCardsView.as_view(),
        name="report-cards",
    ),
    path(
        "report-cards/<int:pk>/students/<int:enrollment_pk>/comment/",
        ReportCommentView.as_view(),
        name="report-comment",
    ),
    path(
        "examination-results/",
        ExaminationResultsView.as_view(),
        name="examination-results",
    ),
    path(
        "examination-analytics/",
        ExaminationAnalyticsView.as_view(),
        name="examination-analytics",
    ),
    path(
        "examination-analytics/school/",
        SchoolAnalyticsView.as_view(),
        name="school-analytics",
    ),
    path(
        "examination-analytics/teacher/",
        TeacherAnalyticsView.as_view(),
        name="teacher-analytics",
    ),
    path("profile/me/", MyProfileView.as_view(), name="my-profile"),
    path("profile/activity/", AdminActivityView.as_view(), name="admin-activity"),
    path("students/<int:pk>/transcript/", TranscriptView.as_view(), name="transcript"),
    path(
        "students/<int:pk>/transcript/release/",
        TranscriptReleaseView.as_view(),
        name="transcript-release",
    ),
    path(
        "students/<int:pk>/profile/",
        AdminStudentProfileView.as_view(),
        name="admin-student-profile",
    ),
    path("teacher/dashboard/", TeacherDashboardView.as_view(), name="teacher-dashboard"),
    path("admin/dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"),
    path("student/dashboard/", StudentDashboardView.as_view(), name="student-dashboard"),
    path("student/attendance/", StudentAttendanceView.as_view(), name="student-attendance"),
    path("student/report-cards/", StudentReportCardsView.as_view(), name="student-report-cards"),
    path("admin/attendance/", AdminAttendanceView.as_view(), name="admin-attendance"),
    path(
        "admin/attendance/classes/<int:pk>/",
        AdminClassAttendanceView.as_view(),
        name="admin-class-attendance",
    ),
    path("teachers/", TeacherListView.as_view(), name="teacher-list"),
    path("teachers/<int:pk>/", TeacherDetailView.as_view(), name="teacher-detail"),
    path("timetable/me/", MyTimetableView.as_view(), name="my-timetable"),
]