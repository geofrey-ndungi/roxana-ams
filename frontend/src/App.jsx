import { useEffect } from "react";
import Login from "./pages/Login";
import Subjects from "./pages/Subjects";
import { Route, Routes, useNavigate } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Attendance from "./pages/Attendance";
import StudentProfile from "./pages/StudentProfile";
import AppLayout from "./components/AppLayout";
import RoleHome from "./components/RoleHome";
import Dashboard from "./pages/Dashboard";
import MyAttendance from "./pages/MyAttendance";
import TimetableHome from "./pages/TimetableHome";
import Examinations from "./pages/Examinations";
import ReportCards from "./pages/ReportCards";
import ExamAnalytics from "./pages/ExamAnalytics";
import NavigationProgress from "./components/NavigationProgress";
import Students from "./pages/Students";
import Teachers from "./pages/Teachers";
import TeacherProfile from "./pages/TeacherProfile";
import Classes from "./pages/Classes";
import ClassProfile from "./pages/ClassProfile";



function App() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleSessionExpired = () => {
      // Navigate to login, passing a flag along so Login knows to
      // show the "session timed out" message.
      navigate("/login", { state: { sessionExpired: true } });
    };

    window.addEventListener("session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener("session-expired", handleSessionExpired);
    };
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    navigate("/login"); // when session expired, navigate to /login
  };

  return (
    <>
      <NavigationProgress />
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Pages that share the sidebar / header shell */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout onLogout={handleLogout} />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<RoleHome />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/students" element={<Students />} />
          <Route path="/students/:studentId" element={<StudentProfile />} />
          <Route path="/teachers" element={<Teachers />} />
          <Route path="/teachers/:teacherId" element={<TeacherProfile />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="classes/:id" element={<ClassProfile />} />
          <Route path="/subjects" element={<Subjects />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/profile" element={<StudentProfile />} />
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
          <Route path="/examinations/report-cards" element={<ReportCards />} />
          <Route path="/examinations/analytics" element={<ExamAnalytics />} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
