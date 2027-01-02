import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AdminResults from "./results/AdminResults";
import StudentResults from "./results/StudentResults";
import TeacherResults from "./results/TeacherResults";
import "./Examinations.css";

// The results page. Each role has its own version.
function Examinations() {
  const { t } = useTranslation();
  const { user } = useOutletContext();

  if (user?.role === "ADMIN") return <AdminResults />;
  if (user?.role === "TEACHER") return <TeacherResults />;
  if (user?.role === "STUDENT") return <StudentResults user={user} />;

  return (
    <div className="ui-page">
      <div className="ui-message" role="alert">
        <h2>{t("exams.accountFailed")}</h2>
        <p>{t("exams.refresh")}</p>
      </div>
    </div>
  );
}

export default Examinations;
