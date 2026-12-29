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
    <div className="ui-page">
      <div className="ui-message" role="alert">
        <h2>Your account didn’t load</h2>
        <p>Refresh the page to try again.</p>
      </div>
    </div>
  );
}

export default Examinations;
