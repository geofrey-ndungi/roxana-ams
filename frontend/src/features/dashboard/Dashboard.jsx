import { Navigate, useOutletContext } from "react-router-dom";
import AdminDashboard from "./AdminDashboard.jsx";
import StudentDashboard from "./student/StudentDashboard";
import TeacherDashboard from "./teacher/TeacherDashboard";

// "/dashboard" shows a different page depending on who is logged in.
function Dashboard() {
  const { user } = useOutletContext();

  if (user?.role === "ADMIN") return <AdminDashboard />;
  if (user?.role === "TEACHER") return <TeacherDashboard />;

  if (user?.role === "STUDENT") return <StudentDashboard />;

  return <Navigate to="/" replace />;
}

export default Dashboard;
