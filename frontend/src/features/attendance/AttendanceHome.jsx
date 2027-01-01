import { Navigate, useOutletContext } from "react-router-dom";
import Attendance from "./Attendance";
import AdminAttendance from "./admin/AdminAttendance";

// "/attendance" shows the whole school to an admin, and their own class to a teacher.
function AttendanceHome() {
  const { user } = useOutletContext();

  if (user?.role === "ADMIN") return <AdminAttendance />;
  if (!user?.class_teacher_of?.length) return <Navigate to="/" replace />;
  return <Attendance />;
}

export default AttendanceHome;
