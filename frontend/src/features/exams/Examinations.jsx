import { useOutletContext } from "react-router-dom";
import AdminResults from "./results/AdminResults";
import StudentResults from "./results/StudentResults";
import TeacherResults from "./results/TeacherResults";
import "./Examinations.css";

// The results page. Each role has its own version.
function Examinations() {
  const { user } = useOutletContext();

  if (user?.role === "ADMIN") return <AdminResults />;
  if (user?.role === "TEACHER") return <TeacherResults />;
  if (user?.role === "STUDENT") return <StudentResults user={user} />;

  return (
    <div className="ex-page">
      <header className="ex-header">
        <h1>Examination results</h1>
      </header>
      <div className="ex-alert ex-alert-error" role="alert">
        Couldn't load your account.
      </div>
    </div>
  );
}

export default Examinations;
