import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import ClassDay from "./ClassDay";
import SchoolDay from "./SchoolDay";
import { lastSchoolDay, readDay } from "../schoolDay";
import useDay from "./useDay";
import "./AdminAttendance.css";

// The day, the list and the open class are in the address, so a reload keeps them:
// /attendance?date=2026-10-16&view=away and /attendance/3?date=2026-10-16
function AdminAttendance() {
  const { classId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const last = lastSchoolDay();
  const day = readDay(params.get("date"), last);
  const view = params.get("view") === "away" ? "away" : "classes";
  const loaded = useDay(classId ? null : "/admin/attendance/", day);

  // Where everything was before, so it comes in from the right side
  const [before, setBefore] = useState({ classId, day, opened: null, slide: "", move: "" });
  if (before.classId !== classId) {
    setBefore({
      classId,
      day,
      opened: before.classId || null,
      slide: "",
      move: classId ? "is-forward" : "is-back",
    });
  } else if (before.day !== day) {
    setBefore({ ...before, day, slide: day > before.day ? "is-later" : "is-earlier" });
  }

  const change = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key),
    );
    setParams(next, { replace: true });
  };
  const changeDay = (next) => change({ date: next === last ? null : next });
  const search = params.size ? `?${params}` : "";

  return (
    <div className="ui-panes aa-page">
      <div key={classId || "school"} className={`aa-view ${before.move}`}>
        {classId ? (
          <ClassDay
            classId={classId}
            name={loaded.data?.classes.find(({ id }) => String(id) === classId)?.name}
            day={day}
            last={last}
            slide={before.slide}
            onDay={changeDay}
            onBack={() => navigate(`/attendance${search}`)}
          />
        ) : (
          <SchoolDay
            loaded={loaded}
            day={day}
            last={last}
            view={view}
            slide={before.slide}
            returnedFrom={before.opened}
            linkTo={(id) => `/attendance/${id}${search}`}
            onDay={changeDay}
            onView={(next) => change({ view: next === "away" ? next : null })}
          />
        )}
      </div>
    </div>
  );
}

export default AdminAttendance;
