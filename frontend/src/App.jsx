import { useEffect } from "react";
import Login from "./features/auth/Login";
import Subjects from "./features/subjects/Subjects";
import { Route, Routes, useNavigate } from "react-router-dom";
import AttendanceHome from "./features/attendance/AttendanceHome";
import StudentProfile from "./features/students/StudentProfile";
import MyProfile from "./features/students/MyProfile";
import Settings from "./features/settings/Settings";
import Help from "./features/help/Help";
import Privacy from "./features/help/Privacy";
import Terms from "./features/help/Terms";
import NotFound from "./layout/NotFound";
import PageShell from "./layout/PageShell";
import usePageScroll from "./layout/usePageScroll";
import RoleHome from "./layout/RoleHome";
import Dashboard from "./features/dashboard/Dashboard";
import MyAttendance from "./features/attendance/MyAttendance";
import TimetableHome from "./features/timetable/TimetableHome";
import Examinations from "./features/exams/Examinations";
import ReportCardsHome from "./features/exams/ReportCardsHome";
import ExamAnalyticsHome from "./features/exams/ExamAnalyticsHome";
import NavigationProgress from "./layout/NavigationProgress";
import Students from "./features/students/Students";
import AddStudent from "./features/students/AddStudent";
import EnrollBoard from "./features/students/EnrollBoard";
import EnrollStudents from "./features/students/EnrollStudents";
import Teachers from "./features/teachers/Teachers";
import NewTeacher from "./features/teachers/NewTeacher";
import TeacherProfile from "./features/teachers/TeacherProfile";
import AcademicYears from "./features/years/AcademicYears";
import Announcements from "./features/announcements/Announcements";
import Classes from "./features/classes/Classes";
import ClassProfile from "./features/classes/ClassProfile";
import { forgetPhotos } from "./api/photos";
import { endSession, watchIdle } from "./utils/session";
import { startScrollBounce } from "./utils/scrollBounce";



function App() {
  const navigate = useNavigate();
  usePageScroll();

  useEffect(() => {
    const handleSessionExpired = (event) => {
      forgetPhotos();
      // Navigate to login, passing flags along so Login knows which
      // message to show. None when they pressed Log out in another tab.
      navigate("/login", {
        replace: true,
        state: {
          sessionExpired: !event.detail?.loggedOut,
          reason: event.detail?.reason,
        },
      });
    };

    window.addEventListener("session-expired", handleSessionExpired);
    const stopWatching = watchIdle();

    return () => {
      stopWatching();
      window.removeEventListener("session-expired", handleSessionExpired);
    };
  }, [navigate]);

  useEffect(() => startScrollBounce(), []);

  const handleLogout = () => {
    endSession();
    forgetPhotos();
    navigate("/login"); // when session expired, navigate to /login
  };

  return (
    <>
      <NavigationProgress />
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Pages that share the sidebar / header shell */}
        <Route element={<PageShell onLogout={handleLogout} />}>
          <Route path="/help" element={<Help />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/" element={<RoleHome />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/students" element={<Students />} />
          <Route path="/new-student" element={<AddStudent />} />
          <Route path="/students/enroll" element={<EnrollBoard />} />
          <Route path="/students/enroll/list" element={<EnrollStudents />} />
          <Route path="/students/:studentId" element={<StudentProfile />} />
          <Route path="/teachers" element={<Teachers />} />
          <Route path="/teachers/new" element={<NewTeacher />} />
          <Route path="/teachers/:teacherId" element={<TeacherProfile />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="classes/:id" element={<ClassProfile />} />
          <Route path="/academic-years" element={<AcademicYears />} />
          <Route path="/announcements/:announcementId?" element={<Announcements />} />
          <Route path="/subjects/:subjectId?" element={<Subjects />} />
          <Route path="/attendance/:classId?" element={<AttendanceHome />} />
          <Route path="/profile" element={<MyProfile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/my-attendance" element={<MyAttendance />} />
          <Route path="/timetable" element={<TimetableHome />} />
          <Route path="/examinations/results" element={<Examinations />} />
          <Route
            path="/examinations/results/:examId"
            element={<Examinations />}
          />
          <Route
            path="/examinations/results/:examId/classes/:classExamId"
            element={<Examinations />}
          />
          <Route path="/examinations/report-cards" element={<ReportCardsHome />} />
          <Route path="/examinations/analytics" element={<ExamAnalyticsHome />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

export default App;
