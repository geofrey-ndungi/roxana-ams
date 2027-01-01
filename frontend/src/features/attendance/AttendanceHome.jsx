import { useOutletContext } from "react-router-dom";
import Attendance from "./Attendance";
import AdminAttendance from "./admin/AdminAttendance";

// "/attendance" shows the whole school to an admin, and their own class to a teacher.
function AttendanceHome() {
  const { user } = useOutletContext();

  if (user?.role === "ADMIN") return <AdminAttendance />;
  return <Attendance />;
}

export default AttendanceHome;
