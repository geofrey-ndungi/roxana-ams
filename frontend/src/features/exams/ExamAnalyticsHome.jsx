import { useOutletContext } from "react-router-dom";
import ExamAnalytics from "./ExamAnalytics";
import AdminExamAnalytics from "./school/AdminExamAnalytics";

// The admin starts with the whole school, a teacher with their class
function ExamAnalyticsHome() {
  const { user } = useOutletContext();
  return user?.role === "ADMIN" ? <AdminExamAnalytics /> : <ExamAnalytics />;
}

export default ExamAnalyticsHome;
