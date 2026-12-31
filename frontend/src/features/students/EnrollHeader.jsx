import { useNavigate } from "react-router-dom";
import Breadcrumbs from "../../components/Breadcrumbs";
import Segments from "../../components/Segments";

const VIEWS = [
  { value: "/students/enroll/list", label: "List" },
  { value: "/students/enroll", label: "Board" },
];

export function EnrollBreadcrumbs() {
  return (
    <Breadcrumbs
      items={[
        { label: "Students", to: "/students" },
        { label: "Enroll students", current: true },
      ]}
    />
  );
}

// waiting: how many students have no class for the year
// children: the buttons after the switch between the list and the board
function EnrollHeader({ view, waiting, year, children }) {
  const navigate = useNavigate();
  return (
    <header className="ui-header en-header">
      <div>
        <h1 className="ui-title">Enroll students</h1>
        {year && (
          <p className="ui-sub">
            {waiting === 1 ? "1 student has" : `${waiting || "No"} students have`} no class for{" "}
            {year.year}
          </p>
        )}
      </div>
      <div className="ui-actions">
        <Segments
          className="en-views"
          label="View"
          options={VIEWS}
          value={view}
          onChange={(path) => navigate(path)}
        />
        {children}
      </div>
    </header>
  );
}

export default EnrollHeader;
