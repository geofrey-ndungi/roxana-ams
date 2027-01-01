import { Navigate, useOutletContext } from "react-router-dom";
import ReportCards from "./ReportCards";

// A report card has every learning area, so it isn't for someone who teaches only one.
function ReportCardsHome() {
  const { user } = useOutletContext();

  if (user?.role === "TEACHER" && !user.class_teacher_of.length) {
    return <Navigate to="/" replace />;
  }
  return <ReportCards />;
}

export default ReportCardsHome;
