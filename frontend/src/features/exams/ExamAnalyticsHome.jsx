import { useOutletContext } from "react-router-dom";
import ExamAnalytics from "./ExamAnalytics";
import AdminExamAnalytics from "./school/AdminExamAnalytics";
import TeacherAnalytics from "./teacher/TeacherAnalytics";

// The admin starts with the whole school, a class teacher with their class, and a
// teacher without a class with the learning areas they teach
function ExamAnalyticsHome() {
  const { user } = useOutletContext();
  if (user?.role === "ADMIN") return <AdminExamAnalytics />;
  return user?.class_teacher_of?.length ? <ExamAnalytics /> : <TeacherAnalytics />;
}

export default ExamAnalyticsHome;
