import { Navigate, useOutletContext } from "react-router-dom";
import ClassReportCards from "./ClassReportCards";
import ReportCards from "./ReportCards";
import StudentReportCards from "./StudentReportCards";

// A report card has every learning area, so it isn't for someone who teaches only one.
function ReportCardsHome() {
  const { user } = useOutletContext();

  if (user?.role === "STUDENT") return <StudentReportCards />;
  if (user?.role !== "TEACHER") return <ReportCards />;
  if (!user.class_teacher_of.length) return <Navigate to="/" replace />;
  return <ClassReportCards />;
}

export default ReportCardsHome;
