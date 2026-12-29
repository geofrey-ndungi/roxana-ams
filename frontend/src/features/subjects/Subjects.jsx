import { useState, useEffect } from "react";
import api from "../../api/axios";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import { plural } from "../../utils/format";
import { subjectColor } from "../timetable/timetable";
import "./Subjects.css";

function Subjects() {
  const [subjects, setSubjects] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchSubjects = async () => {
      try {
        const response = await api.get("/subjects/");
        setSubjects(response.data);
      } catch (err) {
        setError("Subjects didn’t load");
        console.error(err);
      } finally {
        setLoaded(true);
      }
    };

    fetchSubjects();
  }, []);

  if (!loaded) {
    return (
      <div className="ui-page">
        <PageSkeleton label="Loading subjects" cards={[[92, 92, 92, 92], [92, 92, 92, 92]]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
          <p>Refresh the page to try again.</p>
        </div>
      </div>
    );
  }

  // Only show subjects whose name or code matches what's typed.
  const query = search.trim().toLowerCase();
  const visibleSubjects = subjects.filter(
    (subject) =>
      subject.name.toLowerCase().includes(query) ||
      (subject.code || "").toLowerCase().includes(query),
  );

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Subjects</h1>
          <p className="ui-sub">{plural(subjects.length, "subject")}</p>
        </div>
      </header>

      {subjects.length > 0 && (
        <div className="ui-toolbar">
          <SearchField
            label="Search subjects"
            placeholder="Subject or code"
            value={search}
            onChange={setSearch}
          />
        </div>
      )}

      {visibleSubjects.length === 0 ? (
        <div className="ui-message" role="status">
          <h2>{subjects.length ? "No subjects found" : "No subjects yet"}</h2>
        </div>
      ) : (
        <ul className="ui-tiles sj-list">
          {visibleSubjects.map((subject) => (
            <li
              className="ui-card"
              key={subject.id}
              style={{ "--subject": subjectColor(subject.id) }}
            >
              <span className="sj-letter" aria-hidden="true">
                {subject.name.charAt(0)}
              </span>
              <div>
                <h2>{subject.name}</h2>
                {subject.code && <p>{subject.code}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default Subjects;
