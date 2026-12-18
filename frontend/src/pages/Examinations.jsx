import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Check, LockKeyhole, X } from "lucide-react";
import api from "../api/axios";
import addIcon from "../assets/examinations/add.svg";
import chevronIcon from "../assets/examinations/chevron.svg";
import languageDropdownIcon from "../assets/examinations/language-dropdown.svg";
import searchIcon from "../assets/examinations/search.svg";
import "./Examinations.css";

const errorMessage = (error, fallback) =>
  error.response?.data?.detail || fallback;

const getExamGroupKey = (exam) =>
  `${exam.term ?? exam.term_label}:${exam.title.trim().toLocaleLowerCase()}`;

const formatExamDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
};

const formatMark = (value) => {
  const number = Number(value);
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
};

function Examinations() {
  const { user } = useOutletContext();
  const accountName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "Administrator";
  const accountInitial = accountName.trim().charAt(0).toUpperCase() || "?";
  const [examinations, setExaminations] = useState([]);
  const [examinationsLoading, setExaminationsLoading] = useState(true);
  const [terms, setTerms] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [adminScreen, setAdminScreen] = useState("list");
  const [selectedGroupKey, setSelectedGroupKey] = useState("");
  const [examSearch, setExamSearch] = useState("");
  const [examStatusFilter, setExamStatusFilter] = useState("all");
  const [adminRoster, setAdminRoster] = useState([]);
  const [adminRosterExamId, setAdminRosterExamId] = useState("");
  const [adminRosterLoading, setAdminRosterLoading] = useState(false);
  const [mobileSubjectId, setMobileSubjectId] = useState("");
  const [results, setResults] = useState(null);
  const [resultsExamId, setResultsExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [roster, setRoster] = useState([]);
  const [rosterSubjectId, setRosterSubjectId] = useState("");
  const [scores, setScores] = useState({});
  const [title, setTitle] = useState("");
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [includeRankings, setIncludeRankings] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [releaseConfirmationOpen, setReleaseConfirmationOpen] = useState(false);
  const [markSubjectId, setMarkSubjectId] = useState(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const noticeTimer = useRef(null);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const showNotice = (message) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 5000);
  };

  useEffect(() => {
    if (!createDialogOpen && !releaseConfirmationOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        setCreateDialogOpen(false);
        setReleaseConfirmationOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createDialogOpen, releaseConfirmationOpen, busy]);

  const loadExaminations = useCallback(async () => {
    setError("");
    setExaminationsLoading(true);
    try {
      const response = await api.get("/examinations/");
      setExaminations(response.data);
      setSelectedId((current) =>
        response.data.some((exam) => String(exam.id) === String(current))
          ? current
          : String(response.data[0]?.id || "")
      );
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't load examinations."));
    } finally {
      setExaminationsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get("/examinations/")
      .then((response) => {
        if (!active) return;
        setExaminations(response.data);
        setSelectedId((current) =>
          response.data.some((exam) => String(exam.id) === String(current))
            ? current
            : String(response.data[0]?.id || "")
        );
      })
      .catch((requestError) => {
        if (active) {
          setError(errorMessage(requestError, "Couldn't load examinations."));
        }
      })
      .finally(() => {
        if (active) setExaminationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user?.role !== "ADMIN") return;
    Promise.all([api.get("/terms/"), api.get("/school-classes/")])
      .then(([termResponse, classResponse]) => {
        setTerms(termResponse.data);
        setClasses(
          classResponse.data.filter((schoolClass) =>
            /\bgrade\s*[4-9]\b/i.test(schoolClass.name)
          )
        );
      })
      .catch((requestError) => {
        setError(errorMessage(requestError, "Couldn't load classes and terms."));
      });
  }, [user?.role]);

  const selectedExam = useMemo(
    () => examinations.find((exam) => String(exam.id) === String(selectedId)),
    [examinations, selectedId]
  );
  const examGroups = useMemo(() => {
    const groups = new Map();
    examinations.forEach((exam) => {
      const key = getExamGroupKey(exam);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          title: exam.title,
          term: exam.term_label,
          exams: [],
        });
      }
      groups.get(key).exams.push(exam);
    });

    return Array.from(groups.values()).map((group) => ({
      ...group,
      exams: group.exams.sort((a, b) =>
        a.class_name.localeCompare(b.class_name)
      ),
      isReleased:
        group.exams.length > 0 &&
        group.exams.every((exam) => Boolean(exam.released_at)),
      createdAt: group.exams
        .map((exam) => exam.created_at)
        .filter(Boolean)
        .sort()
        .at(-1),
    }));
  }, [examinations]);
  const selectedGroup = examGroups.find(
    (group) => group.key === selectedGroupKey
  );
  const filteredExamGroups = examGroups.filter((group) => {
    const matchesSearch = `${group.title} ${group.term}`
      .toLocaleLowerCase()
      .includes(examSearch.trim().toLocaleLowerCase());
    const matchesStatus =
      examStatusFilter === "all" ||
      (examStatusFilter === "released" && group.isReleased) ||
      (examStatusFilter === "pending" && !group.isReleased);
    return matchesSearch && matchesStatus;
  });
  const isSelectedExamComplete =
    Boolean(selectedExam?.subject_count) &&
    selectedExam?.submitted_count === selectedExam?.subject_count;
  const pendingSubjects =
    selectedExam?.subjects.filter((subject) => !subject.submitted) || [];
  const visibleAdminRoster =
    adminRosterExamId === String(selectedId) ? adminRoster : [];
  const currentAdminResults =
    resultsExamId === String(selectedId) ? results : null;
  const adminMarksByEnrollment = useMemo(() => {
    const marks = new Map();
    (currentAdminResults?.marks || []).forEach((mark) => {
      if (!marks.has(String(mark.enrollment))) {
        marks.set(String(mark.enrollment), new Map());
      }
      marks.get(String(mark.enrollment)).set(String(mark.subject), mark);
    });
    return marks;
  }, [currentAdminResults]);

  useEffect(() => {
    if (!selectedId || (user?.role === "TEACHER" && !selectedExam?.released_at)) {
      return;
    }
    if (user?.role === "ADMIN" && adminScreen !== "class") {
      return;
    }

    let active = true;
    api
      .get("/examination-results/", {
        params: { examination: selectedId },
      })
      .then((response) => {
        if (active) {
          setResults(response.data);
          setResultsExamId(String(selectedId));
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(errorMessage(requestError, "Couldn't load examination results."));
        }
      });
    return () => {
      active = false;
    };
  }, [adminScreen, selectedId, selectedExam?.released_at, user?.role]);

  useEffect(() => {
    if (
      user?.role !== "ADMIN" ||
      adminScreen !== "class" ||
      !selectedExam?.subjects.length
    ) {
      return;
    }

    let active = true;
    const rosterAssignment = selectedExam.subjects[0];
    api
      .get(`/examination-subjects/${rosterAssignment.id}/marks/`)
      .then((response) => {
        if (!active) return;
        setAdminRoster(response.data.students);
        setAdminRosterExamId(String(selectedExam.id));
      })
      .catch((requestError) => {
        if (active) {
          setError(errorMessage(requestError, "Couldn't load the class roster."));
        }
      })
      .finally(() => {
        if (active) setAdminRosterLoading(false);
      });

    return () => {
      active = false;
    };
  }, [adminScreen, selectedExam?.id, selectedExam?.subjects, user?.role]);

  useEffect(() => {
    if (user?.role !== "TEACHER" || !subjectId) return;

    let active = true;
    api
      .get(`/examination-subjects/${subjectId}/marks/`)
      .then((response) => {
        if (!active) return;
        setRoster(response.data.students);
        setRosterSubjectId(String(subjectId));
        setScores(
          Object.fromEntries(
            response.data.students.map((student) => [
              student.enrollment,
              student.score,
            ])
          )
        );
      })
      .catch((requestError) => {
        if (active) {
          setError(errorMessage(requestError, "Couldn't load the class marksheet."));
        }
      });
    return () => {
      active = false;
    };
  }, [subjectId, user?.role]);

  const saveMarks = async () => {
    const marks = roster
      .filter((student) => String(scores[student.enrollment] ?? "").trim() !== "")
      .map((student) => ({
        enrollment: student.enrollment,
        score: scores[student.enrollment],
      }));
    await api.put(`/examination-subjects/${subjectId}/marks/`, { marks });
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveMarks();
      showNotice("Draft marks saved.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't save the marks."));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitMarks = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveMarks();
      await api.post(`/examination-subjects/${subjectId}/submit/`);
      showNotice("Marks submitted. They are now locked for this subject.");
      await loadExaminations();
      const response = await api.get(`/examination-subjects/${subjectId}/marks/`);
      setRoster(response.data.students);
      setScores(
        Object.fromEntries(
          response.data.students.map((student) => [
            student.enrollment,
            student.score,
          ])
        )
      );
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't submit these marks."));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await api.post("/examinations/", {
        title,
        term: Number(termId),
        school_class: Number(classId),
      });
      setTitle("");
      setCreateDialogOpen(false);
      setSelectedId(String(response.data.id));
      showNotice("Examination created. Assigned teachers can now enter marks.");
      await loadExaminations();
      setSelectedId(String(response.data.id));
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't create the examination."));
    } finally {
      setBusy(false);
    }
  };

  const handleRelease = async () => {
    if (!selectedExam) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/examinations/${selectedExam.id}/release/`, {
        include_rankings: includeRankings,
      });
      setReleaseConfirmationOpen(false);
      showNotice("Results released to students.");
      await loadExaminations();
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't release the results."));
    } finally {
      setBusy(false);
    }
  };

  const openAdminClass = (exam) => {
    setSelectedId(String(exam.id));
    setAdminScreen("class");
    setAdminRoster([]);
    setAdminRosterExamId("");
    setAdminRosterLoading(Boolean(exam.subjects.length));
    setStudentSearch("");
    setMobileSubjectId("");
    setIncludeRankings(false);
    setError("");
  };

  const isTeacher = user?.role === "TEACHER";
  const isAdmin = user?.role === "ADMIN";
  const isStudent = user?.role === "STUDENT";
  const visibleResults =
    resultsExamId === String(selectedId) ? results : null;
  const visibleRoster =
    rosterSubjectId === String(subjectId) ? roster : [];
  const visibleScores =
    rosterSubjectId === String(subjectId) ? scores : {};
  const availableMarkSubjects = selectedExam?.subjects || [];
  const activeMarkSubjectId =
    markSubjectId === null
      ? isStudent
        ? ""
        : String(availableMarkSubjects[0]?.subject || "")
      : String(markSubjectId);
  const tableColumnCount =
    (isStudent ? 0 : 1) + (activeMarkSubjectId ? 0 : 1) + 3;
  const tableMarks = (visibleResults?.marks || []).filter((mark) => {
    const matchesSubject =
      !activeMarkSubjectId ||
      String(mark.subject) === String(activeMarkSubjectId);
    const matchesSearch = mark.student_name
      .toLowerCase()
      .includes(studentSearch.trim().toLowerCase());
    return matchesSubject && matchesSearch;
  });
  const visibleRankings = (visibleResults?.rankings || []).filter(
    (row) =>
      row.type === "CLASS" ||
      !activeMarkSubjectId ||
      String(row.subject) === String(activeMarkSubjectId)
  );
  const currentAssignment = selectedExam?.subjects.find(
    (subject) => String(subject.id) === String(subjectId)
  );

  const selectedClassMarks = selectedExam?.subjects || [];
  const activeMobileSubjectId =
    mobileSubjectId || String(selectedClassMarks[0]?.subject || "");
  const activeMobileSubject = selectedClassMarks.find(
    (subject) => String(subject.subject) === activeMobileSubjectId
  );
  const filteredAdminRoster = visibleAdminRoster.filter((student) =>
    student.student_name
      .toLocaleLowerCase()
      .includes(studentSearch.trim().toLocaleLowerCase())
  );

  return (
    <div className={`ex-page ${isAdmin ? "ex-admin-page" : ""}`}>
      {isAdmin && (
        <div className="ex-admin-workspace-bar">
          <strong className="ex-admin-workspace-title">
            School administration
          </strong>
          <label className="ex-admin-workspace-search">
            <img src={searchIcon} alt="" />
            <span className="sr-only">Search exams</span>
            <input
              type="search"
              placeholder="Search exams"
              value={examSearch}
              onFocus={() => {
                if (adminScreen !== "list") setAdminScreen("list");
              }}
              onChange={(event) => setExamSearch(event.target.value)}
            />
          </label>
          <span className="ex-admin-academic-year">
            Academic year {new Date().getFullYear()}
          </span>
          <div className="ex-admin-workspace-controls">
            <div className="ex-admin-language" aria-label="Current language: English">
              <span>English</span>
              <img src={languageDropdownIcon} alt="" />
            </div>
            <div className="ex-admin-account" aria-label={`Signed in as ${accountName}`}>
              <span>{accountName}</span>
              <span className="ex-admin-account-avatar" aria-hidden="true">
                {accountInitial}
              </span>
            </div>
          </div>
        </div>
      )}

      {isAdmin ? (
        <main className="ex-admin-content">
          {error && !releaseConfirmationOpen && (
            <div className="ex-alert ex-alert-error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="ex-alert ex-alert-success" role="status">
              {notice}
            </div>
          )}

          {adminScreen === "list" && (
            <>
              <p className="ex-admin-breadcrumb">Examinations / Results</p>
              <header className="ex-admin-heading">
                <div>
                  <h1>Examination results</h1>

                </div>
                <button
                  type="button"
                  className="ex-button ex-create-button ex-admin-create"
                  onClick={() => {
                    setError("");
                    setCreateDialogOpen(true);
                  }}
                >
                  <img src={addIcon} alt="" />
                  New examination
                </button>
              </header>

              <section className="ex-admin-filters" aria-label="Filter examinations">
                <label className="ex-admin-search ex-admin-list-search">
                  <img src={searchIcon} alt="" />
                  <span className="sr-only">Search exams</span>
                  <input
                    type="search"
                    placeholder="Search exams"
                    value={examSearch}
                    onChange={(event) => setExamSearch(event.target.value)}
                  />
                </label>
                <div className="ex-admin-filter-chips" aria-label="Result status">
                  {[
                    ["all", "All statuses"],
                    ["released", "Results released"],
                    ["pending", "Pending"],
                  ].map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={`ex-admin-filter-chip ${
                        examStatusFilter === value ? "is-active" : ""
                      }`}
                      aria-pressed={examStatusFilter === value}
                      onClick={() => setExamStatusFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="ex-admin-results-count">
                  {examinationsLoading
                    ? "Loading…"
                    : `${filteredExamGroups.length} ${
                        filteredExamGroups.length === 1 ? "exam" : "past exams"
                      }`}
                </span>
              </section>

              <section className="ex-admin-list-card" aria-label="Past examinations">
                {examinationsLoading ? (
                  <div className="ex-admin-loading" role="status">
                    <h2>Loading examinations…</h2>
                    <p>Fetching exam dates and release status.</p>
                    <div className="ex-admin-skeleton-list" aria-hidden="true">
                      {Array.from({ length: 4 }, (_, index) => (
                        <span key={index} />
                      ))}
                    </div>
                  </div>
                ) : examinations.length === 0 && error ? (
                  <div className="ex-admin-empty">
                    <h2>Could not load examinations</h2>
                    <p>Check your connection and try again.</p>
                    <button
                      type="button"
                      className="ex-admin-pill-button"
                      onClick={loadExaminations}
                    >
                      Try again
                    </button>
                  </div>
                ) : examinations.length === 0 ? (
                  <div className="ex-admin-empty">
                    <h2>No past exams yet</h2>
                    <p>Past examinations will appear here when they are available.</p>
                    <p>There are no results to review or release.</p>
                  </div>
                ) : filteredExamGroups.length === 0 ? (
                  <div className="ex-admin-empty ex-admin-filter-empty">
                    <h2>No matching examinations</h2>
                    <p>Try a different search or status filter.</p>
                  </div>
                ) : (
                  <>
                    <div className="ex-admin-table-wrap">
                      <table className="ex-admin-table">
                        <thead>
                          <tr>
                            <th>Exam name</th>
                            <th>Academic year / term</th>
                            <th>Date created</th>
                            <th>Status</th>
                            <th><span className="sr-only">Action</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredExamGroups.map((group) => (
                            <tr key={group.key}>
                              <td>
                                <button
                                  type="button"
                                  className="ex-admin-link"
                                  onClick={() => {
                                    setSelectedGroupKey(group.key);
                                    setAdminScreen("classes");
                                    setError("");
                                  }}
                                >
                                  {group.title}
                                </button>
                              </td>
                              <td>{group.term}</td>
                              <td>{formatExamDate(group.createdAt)}</td>
                              <td>
                                <span
                                  className={`ex-admin-status ${
                                    group.isReleased ? "is-released" : "is-pending"
                                  }`}
                                >
                                  {group.isReleased
                                    ? "Results released"
                                    : "Pending"}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="ex-admin-row-action"
                                  onClick={() => {
                                    setSelectedGroupKey(group.key);
                                    setAdminScreen("classes");
                                    setError("");
                                  }}
                                >
                                  View exam
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="ex-admin-list-footer">
                      Showing {filteredExamGroups.length} of {examGroups.length}{" "}
                      examinations
                    </p>
                  </>
                )}
              </section>
            </>
          )}

          {adminScreen === "classes" && (
            <>
              <p className="ex-admin-breadcrumb">
                <button
                  type="button"
                  onClick={() => setAdminScreen("list")}
                >
                  Examinations / Results
                </button>
                <span aria-hidden="true">/</span>
                <span>{selectedGroup?.title || "Examination"}</span>
              </p>
              {selectedGroup ? (
                <>
                  <header className="ex-admin-detail-heading">
                    <h1>{selectedGroup.title}</h1>
                    <p>{selectedGroup.term}</p>
                  </header>
                  <section className="ex-admin-metrics" aria-label="Exam summary">
                    <article>
                      <strong>{selectedGroup.exams.length}</strong>
                      <span>Classes</span>
                    </article>
                    <article>
                      <strong>
                        {
                          selectedGroup.exams.filter(
                            (exam) =>
                              Number(exam.subject_count) > 0 &&
                              exam.submitted_count === exam.subject_count
                          ).length
                        }{" "}
                        of {selectedGroup.exams.length}
                      </strong>
                      <span>Classes complete</span>
                    </article>
                    <article>
                      <strong>
                        {
                          selectedGroup.exams.filter((exam) =>
                            Boolean(exam.released_at)
                          ).length
                        }{" "}
                        of {selectedGroup.exams.length}
                      </strong>
                      <span>Results released</span>
                    </article>
                  </section>

                  {selectedGroup.exams.length === 0 ? (
                    <section className="ex-admin-empty ex-admin-list-card">
                      <h2>No classes for this exam</h2>
                      <p>
                        No classes are listed as sitting this examination yet.
                      </p>
                      <p>
                        Submission progress will appear here when classes are
                        available.
                      </p>
                      <button
                        type="button"
                        className="ex-admin-pill-button"
                        onClick={() => setAdminScreen("list")}
                      >
                        Back to exam list
                      </button>
                    </section>
                  ) : (
                    <>
                      <section className="ex-admin-classes-card">
                        <div className="ex-admin-card-heading">
                          <h2>Classes</h2>
                          <span>Select a class to inspect marks</span>
                        </div>
                        <div className="ex-admin-table-wrap ex-admin-classes-desktop">
                          <table className="ex-admin-table ex-admin-classes-table">
                            <thead>
                              <tr>
                                <th>Class</th>
                                <th>Students</th>
                                <th>Subjects submitted</th>
                                <th>Completion</th>
                                <th>Results</th>
                                <th><span className="sr-only">Action</span></th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedGroup.exams.map((exam) => {
                                const complete =
                                  Number(exam.subject_count) > 0 &&
                                  exam.submitted_count === exam.subject_count;
                                return (
                                  <tr key={exam.id}>
                                    <td>
                                      <button
                                        type="button"
                                        className="ex-admin-link"
                                        onClick={() => openAdminClass(exam)}
                                      >
                                        {exam.class_name}
                                      </button>
                                    </td>
                                    <td>{exam.student_count}</td>
                                    <td>
                                      {exam.submitted_count} of {exam.subject_count}
                                    </td>
                                    <td>
                                      <span
                                        className={`ex-admin-status ${
                                          complete ? "is-released" : "is-pending"
                                        }`}
                                      >
                                        {complete ? "Complete" : "Incomplete"}
                                      </span>
                                    </td>
                                    <td>
                                      <span
                                        className={`ex-admin-status ${
                                          exam.released_at
                                            ? "is-released"
                                            : "is-neutral"
                                        }`}
                                      >
                                        {exam.released_at
                                          ? "Released"
                                          : "Not released"}
                                      </span>
                                    </td>
                                    <td>
                                      <button
                                        type="button"
                                        className="ex-admin-row-action"
                                        onClick={() => openAdminClass(exam)}
                                      >
                                        View class
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="ex-admin-classes-mobile">
                          {selectedGroup.exams.map((exam) => {
                            const complete =
                              Number(exam.subject_count) > 0 &&
                              exam.submitted_count === exam.subject_count;
                            return (
                              <article
                                className="ex-admin-class-card"
                                key={exam.id}
                              >
                                <div className="ex-admin-class-card-heading">
                                  <button
                                    type="button"
                                    className="ex-admin-link"
                                    onClick={() => openAdminClass(exam)}
                                  >
                                    {exam.class_name}
                                  </button>
                                  <span
                                    className={`ex-admin-status ${
                                      complete ? "is-released" : "is-pending"
                                    }`}
                                  >
                                    {complete ? "Complete" : "Incomplete"}
                                  </span>
                                </div>
                                <p>
                                  {exam.submitted_count} of {exam.subject_count}{" "}
                                  subjects submitted · {exam.student_count} students
                                </p>
                                <div className="ex-admin-class-card-footer">
                                  <span
                                    className={`ex-admin-status ${
                                      exam.released_at
                                        ? "is-released"
                                        : "is-neutral"
                                    }`}
                                  >
                                    {exam.released_at
                                      ? "Results released"
                                      : "Not released"}
                                  </span>
                                  <button
                                    type="button"
                                    className="ex-admin-row-action"
                                    onClick={() => openAdminClass(exam)}
                                  >
                                    View class
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                      <div className="ex-admin-navigation-actions">
                        <button
                          type="button"
                          className="ex-admin-pill-button"
                          onClick={() => setAdminScreen("list")}
                        >
                          Back to exam list
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <section className="ex-admin-empty ex-admin-list-card">
                  <h2>Examination not found</h2>
                  <p>This examination is no longer available.</p>
                  <button
                    type="button"
                    className="ex-admin-pill-button"
                    onClick={() => setAdminScreen("list")}
                  >
                    Back to exam list
                  </button>
                </section>
              )}
            </>
          )}

          {adminScreen === "class" && selectedExam && (
            <>
              <p className="ex-admin-breadcrumb">
                <button
                  type="button"
                  onClick={() => setAdminScreen("list")}
                >
                  Results
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => setAdminScreen("classes")}
                >
                  {selectedExam.title}
                </button>
                <span aria-hidden="true">/</span>
                <span>{selectedExam.class_name}</span>
              </p>
              <header className="ex-admin-detail-heading">
                <h1>{selectedExam.class_name}</h1>
                <p>
                  {selectedExam.title} · {selectedExam.term_label}{" "}
                  <span aria-hidden="true">•</span>{" "}
                  {selectedExam.student_count} students
                </p>
              </header>

              <section className="ex-admin-release-card">
                <div>
                  <h2>
                    {selectedExam.released_at
                      ? "Results released"
                      : isSelectedExamComplete
                        ? `All ${selectedExam.subject_count} subjects submitted`
                        : `${selectedExam.submitted_count} of ${selectedExam.subject_count} subjects submitted`}
                  </h2>
                  <p>
                    {selectedExam.released_at
                      ? `Results were released on ${formatExamDate(
                          selectedExam.released_at
                        )}.`
                      : isSelectedExamComplete
                        ? "Every subject teacher has submitted marks. Review the table before releasing."
                        : pendingSubjects.length
                          ? `Waiting for ${pendingSubjects
                              .map((subject) => subject.subject_name)
                              .join(" and ")}. Results cannot be released yet.`
                          : "No subject submissions are available for this class yet."}
                  </p>
                  {!selectedExam.released_at && (
                    <button
                      type="button"
                      className="ex-button ex-release-button"
                      disabled={!isSelectedExamComplete || busy}
                      onClick={() => {
                        setIncludeRankings(false);
                        setReleaseConfirmationOpen(true);
                      }}
                    >
                      Release results to this class
                    </button>
                  )}
                </div>
                <span
                  className={`ex-admin-status ${
                    selectedExam.released_at
                      ? "is-released"
                      : isSelectedExamComplete
                        ? "is-released"
                        : "is-pending"
                  }`}
                >
                  {selectedExam.released_at
                    ? "Released"
                    : isSelectedExamComplete
                      ? "Ready to release"
                      : "Incomplete"}
                </span>
              </section>

              <section className="ex-admin-submissions-card">
                <div className="ex-admin-card-heading">
                  <h2>Subject submissions</h2>
                  <span>
                    Each subject is marked out of{" "}
                    {selectedClassMarks[0]?.max_score || "100"}
                  </span>
                </div>
                {selectedClassMarks.length ? (
                  <div className="ex-admin-subject-grid">
                    {selectedClassMarks.map((subject) => (
                      <article key={subject.id}>
                        <strong>{subject.subject_name}</strong>
                        <span>{subject.teacher_name}</span>
                        <span
                          className={`ex-admin-status ${
                            subject.submitted ? "is-released" : "is-pending"
                          }`}
                        >
                          {subject.submitted ? "Submitted" : "Pending"}
                        </span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="ex-admin-no-subjects">
                    No subject assignments are available for this class.
                  </p>
                )}
              </section>

              <section className="ex-admin-marks-card">
                <div className="ex-admin-marks-heading">
                  <h2>Student marks</h2>
                  <label className="ex-search ex-admin-student-search">
                    <img src={searchIcon} alt="" />
                    <span className="sr-only">Search students</span>
                    <input
                      type="search"
                      placeholder="Search students"
                      value={studentSearch}
                      onChange={(event) => setStudentSearch(event.target.value)}
                    />
                  </label>
                </div>
                <label className="ex-admin-mobile-subject">
                  <span className="sr-only">Choose subject</span>
                  <select
                    value={activeMobileSubjectId}
                    onChange={(event) => setMobileSubjectId(event.target.value)}
                  >
                    {selectedClassMarks.map((subject) => (
                      <option key={subject.id} value={subject.subject}>
                        Subject: {subject.subject_name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="ex-admin-table-wrap">
                  <table className="ex-admin-table ex-admin-marks-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        {selectedClassMarks.map((subject) => (
                          <th key={subject.id} className="ex-admin-desktop-subject">
                            {subject.subject_name}
                          </th>
                        ))}
                        <th className="ex-admin-mobile-mark-heading">
                          Mark / {activeMobileSubject?.max_score || "100"}
                        </th>
                        {isSelectedExamComplete && (
                          <th className="ex-admin-total-heading">Total</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {adminRosterLoading ? (
                        <tr>
                          <td colSpan={selectedClassMarks.length + 2}>
                            Loading student marks…
                          </td>
                        </tr>
                      ) : filteredAdminRoster.map((student) => {
                        const studentMarks =
                          adminMarksByEnrollment.get(String(student.enrollment)) ||
                          new Map();
                        const total = selectedClassMarks.reduce(
                          (sum, subject) =>
                            sum + Number(studentMarks.get(String(subject.subject))?.score || 0),
                          0
                        );
                        const maxTotal = selectedClassMarks.reduce(
                          (sum, subject) => sum + Number(subject.max_score || 100),
                          0
                        );
                        return (
                          <tr key={student.enrollment}>
                            <td>
                              <span className="ex-admin-student-name">
                                {student.student_name}
                              </span>
                            </td>
                            {selectedClassMarks.map((subject) => (
                              <td
                                key={subject.id}
                                className="ex-admin-desktop-subject"
                              >
                                {studentMarks.has(String(subject.subject))
                                  ? formatMark(
                                      studentMarks.get(String(subject.subject)).score
                                    )
                                  : "—"}
                              </td>
                            ))}
                            <td className="ex-admin-mobile-mark">
                              {studentMarks.has(activeMobileSubjectId)
                                ? formatMark(
                                    studentMarks.get(activeMobileSubjectId).score
                                  )
                                : "—"}
                            </td>
                            {isSelectedExamComplete && (
                              <td className="ex-admin-total">
                                {formatMark(total)}/{formatMark(maxTotal)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                      {!adminRosterLoading && filteredAdminRoster.length === 0 && (
                        <tr>
                          <td colSpan={selectedClassMarks.length + 2}>
                            {studentSearch
                              ? "No students match your search."
                              : selectedClassMarks.length
                                ? "No students are enrolled in this class."
                                : "No student marks are available."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <p className="ex-admin-marks-note">
                  {isSelectedExamComplete
                    ? `All marks submitted · Totals are out of ${formatMark(
                        selectedClassMarks.reduce(
                          (sum, subject) => sum + Number(subject.max_score || 100),
                          0
                        )
                      )}.`
                    : "Not submitted · Totals appear when all subjects are submitted."}
                </p>
                {visibleRankings.length > 0 && (
                  <div className="ex-rankings">
                    <h3>Rankings</h3>
                    <div className="ex-admin-table-wrap">
                      <table className="ex-admin-table">
                        <thead>
                          <tr>
                            <th>Ranking</th>
                            <th>Student</th>
                            <th>Rank</th>
                            <th>Average</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRankings.map((row, index) => (
                            <tr
                              key={`${row.type}-${row.subject || "class"}-${row.student_id}-${index}`}
                            >
                              <td>
                                {row.type === "CLASS"
                                  ? "Overall class"
                                  : row.subject_name}
                              </td>
                              <td>{row.student_name}</td>
                              <td>{row.rank}</td>
                              <td>{row.percentage}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>

              <div className="ex-admin-navigation-actions">
                <button
                  type="button"
                  className="ex-admin-pill-button"
                  onClick={() => setAdminScreen("classes")}
                >
                  Back to {selectedExam.title}
                </button>
                <button
                  type="button"
                  className="ex-admin-pill-button ex-admin-pill-light"
                  onClick={() => setAdminScreen("list")}
                >
                  All exams
                </button>
              </div>
            </>
          )}

          {adminScreen === "class" && !selectedExam && (
            <section className="ex-admin-empty ex-admin-list-card">
              <h2>Class not found</h2>
              <p>This class examination is no longer available.</p>
              <button
                type="button"
                className="ex-admin-pill-button"
                onClick={() => setAdminScreen("list")}
              >
                Back to exam list
              </button>
            </section>
          )}
        </main>
      ) : (
        <>
      <header className="ex-header">
        <h1>Examination results</h1>
        {isAdmin && (
          <button
            type="button"
            className="ex-button ex-new-button"
            onClick={() => {
              setError("");
              setCreateDialogOpen(true);
            }}
          >
            <img src={addIcon} alt="" />
            New examination
          </button>
        )}
      </header>

      {error && !createDialogOpen && (
        <div className="ex-alert ex-alert-error" role="alert">{error}</div>
      )}
      {notice && <div className="ex-alert ex-alert-success" role="status">{notice}</div>}

      {selectedExam && (
        <section className="ex-exam-selection">
          <label className="ex-select-label">
            <span>Examination</span>
            <div className="ex-select-control">
            <select
              value={selectedId}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setSubjectId("");
                setMarkSubjectId(null);
                setStudentSearch("");
                setIncludeRankings(false);
                setError("");
              }}
            >
              {examinations.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title} · {exam.class_name} · {exam.term_label}
                </option>
              ))}
            </select>
              <img src={chevronIcon} alt="" />
            </div>
          </label>
          <div className="ex-exam-meta">
            <span>{selectedExam.class_name}</span>
            <span className="ex-meta-divider" aria-hidden="true" />
            <span>{selectedExam.term_label}</span>
          </div>
        </section>
      )}

      {isAdmin && selectedExam && (
        <section className="ex-card ex-submission-card">
          <div className="ex-submission-heading">
            <h2>Subject submissions</h2>
            <span className="ex-submission-count">
              {selectedExam.submitted_count} of {selectedExam.subject_count} submitted
            </span>
          </div>
          <div className="ex-submission-grid">
            {selectedExam.subjects.map((subject) => (
              <article className="ex-submission-item" key={subject.id}>
                <strong>{subject.subject_name}</strong>
                <span>{subject.teacher_name}</span>
                <span
                  className={`ex-submission-status ${
                    subject.submitted ? "is-submitted" : ""
                  }`}
                >
                  {subject.submitted ? "Submitted" : "Pending"}
                </span>
              </article>
            ))}
          </div>
          <div className="ex-release-footer">
            {selectedExam.released_at ? (
              <>
                <span className="ex-released-label">
                  <Check size={15} /> Results released
                  {selectedExam.include_rankings ? " · Rankings included" : ""}
                </span>
                <span className="ex-release-complete">Published to students</span>
                <button className="ex-button ex-release-button" disabled>
                  Release results
                </button>
              </>
            ) : (
              <>
                <label className="ex-check">
                  <input
                    type="checkbox"
                    checked={includeRankings}
                    onChange={(event) => setIncludeRankings(event.target.checked)}
                  />
                  Include rankings
                </label>
                <span className="ex-release-complete">
                  {selectedExam.submitted_count === selectedExam.subject_count
                    ? "All subject marks submitted"
                    : `Waiting for ${
                        selectedExam.subject_count - selectedExam.submitted_count
                      } subject submissions`}
                </span>
                <button
                  className="ex-button ex-release-button"
                  onClick={handleRelease}
                  disabled={
                    busy ||
                    selectedExam.submitted_count !== selectedExam.subject_count
                  }
                >
                  Release results
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {isTeacher && selectedExam && selectedExam.subjects.length > 0 && (
        <section className="ex-card ex-teacher-marks">
          <div className="ex-card-heading">
            <div>
              <h2>Enter subject marks</h2>
              <p>Submit a mark for every student when the subject is complete.</p>
            </div>
            <LockKeyhole size={19} />
          </div>
          <label className="ex-mark-subject-label">
            Subject
            <div className="ex-select-control">
              <select
                value={subjectId}
                onChange={(event) => setSubjectId(event.target.value)}
              >
                <option value="">Choose your subject</option>
                {selectedExam.subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.subject_name}{subject.submitted ? " · Submitted" : ""}
                  </option>
                ))}
              </select>
              <img src={chevronIcon} alt="" />
            </div>
          </label>
          {currentAssignment &&
            (currentAssignment.submitted ? (
              <p className="ex-locked-note">
                <LockKeyhole size={16} /> Marks submitted; this subject is locked.
              </p>
            ) : (
              <>
                <div className="ex-table-wrap ex-mark-table">
                  <table className="ex-table">
                    <thead>
                      <tr><th>Student</th><th>Score / 100</th></tr>
                    </thead>
                    <tbody>
                      {visibleRoster.map((student) => (
                        <tr key={student.enrollment}>
                          <td>{student.student_name}</td>
                          <td>
                            <input
                              className="ex-score-input"
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              value={visibleScores[student.enrollment] ?? ""}
                              onChange={(event) =>
                                setScores((current) => ({
                                  ...current,
                                  [student.enrollment]: event.target.value,
                                }))
                              }
                              aria-label={`Mark for ${student.student_name}`}
                            />
                          </td>
                        </tr>
                      ))}
                      {visibleRoster.length === 0 && (
                        <tr><td colSpan="2">No students are enrolled in this class.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="ex-button-row">
                  <button
                    className="ex-button ex-button-light"
                    onClick={handleSaveDraft}
                    disabled={busy || !visibleRoster.length}
                  >
                    Save draft
                  </button>
                  <button
                    className="ex-button ex-button-primary"
                    onClick={handleSubmitMarks}
                    disabled={busy || !visibleRoster.length}
                  >
                    Submit marks
                  </button>
                </div>
              </>
            ))}
        </section>
      )}

      {isTeacher && selectedExam && selectedExam.subjects.length === 0 && (
        <p className="ex-note">
          You are the class teacher for this class, but no subject marks are assigned to you.
        </p>
      )}

      {visibleResults && (
        <section className="ex-card ex-results-card">
          <div className="ex-results-toolbar">
            <div className="ex-results-title">
              <h2>{isStudent ? "My results" : "Marks and grades"}</h2>
              <label className="ex-subject-filter">
                <span className="sr-only">Filter by subject</span>
                <div className="ex-select-control">
                  <select
                    value={activeMarkSubjectId}
                    onChange={(event) => setMarkSubjectId(event.target.value)}
                  >
                    {isStudent && <option value="">All subjects</option>}
                    {!isStudent && availableMarkSubjects.length > 1 && (
                      <option value="">All subjects</option>
                    )}
                    {availableMarkSubjects.map((subject) => (
                      <option key={subject.id} value={subject.subject}>
                        {subject.subject_name}
                      </option>
                    ))}
                  </select>
                  <img src={chevronIcon} alt="" />
                </div>
              </label>
            </div>
            {!isStudent && (
              <label className="ex-search">
                <img src={searchIcon} alt="" />
                <span className="sr-only">Search students</span>
                <input
                  type="search"
                  placeholder="Search students"
                  value={studentSearch}
                  onChange={(event) => setStudentSearch(event.target.value)}
                />
              </label>
            )}
          </div>

          <div className="ex-table-wrap">
            <table className="ex-table">
              <thead>
                <tr>
                  {!isStudent && <th>Student</th>}
                  {!activeMarkSubjectId && <th>Subject</th>}
                  <th>Score / 100</th>
                  <th>Grade</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {tableMarks.map((mark) => (
                  <tr key={`${mark.enrollment}-${mark.subject}`}>
                    {!isStudent && <td>{mark.student_name}</td>}
                    {!activeMarkSubjectId && <td>{mark.subject_name}</td>}
                    <td>{mark.score}</td>
                    <td>
                      <span
                        className={`ex-grade ${
                          mark.grade?.startsWith("EE") ? "ex-grade-high" : ""
                        }`}
                      >
                        {mark.grade}
                      </span>
                    </td>
                    <td>{mark.points}</td>
                  </tr>
                ))}
                {tableMarks.length === 0 && (
                  <tr>
                    <td                     colSpan={tableColumnCount}>
                      {studentSearch
                        ? "No students match your search."
                        : "No marks are available yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {visibleRankings.length > 0 && (
            <div className="ex-rankings">
              <h3>{isAdmin ? "Rankings" : "Rankings available to you"}</h3>
              <div className="ex-table-wrap">
                <table className="ex-table">
                  <thead>
                    <tr><th>Ranking</th><th>Student</th><th>Rank</th><th>Average</th></tr>
                  </thead>
                  <tbody>
                    {visibleRankings.map((row, index) => (
                      <tr key={`${row.type}-${row.subject || "class"}-${row.student_id}-${index}`}>
                        <td>{row.type === "CLASS" ? "Overall class" : row.subject_name}</td>
                        <td>{row.student_name}</td>
                        <td>{row.rank}</td>
                        <td>{row.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {!selectedExam && !isAdmin && (
        <section className="ex-empty">
          <h2>No examinations yet</h2>
          <p>
            {isTeacher
              ? "No examinations have been assigned to your classes."
              : "Published examination results will appear here."}
          </p>
        </section>
      )}
        </>
      )}

      {createDialogOpen && isAdmin && (
        <div
          className="ex-dialog-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setCreateDialogOpen(false);
            }
          }}
        >
          <section
            className="ex-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ex-dialog-title"
          >
            <header className="ex-dialog-header">
              <div>
                <h2 id="ex-dialog-title">New examination</h2>
                <p>Choose the exam name, term, and class.</p>
              </div>
              <button
                type="button"
                className="ex-dialog-close"
                onClick={() => setCreateDialogOpen(false)}
                disabled={busy}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </header>
            <form className="ex-dialog-form" onSubmit={handleCreate}>
              <label>
                Examination name
                <input
                  autoFocus
                  required
                  maxLength={100}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Term 2 Assessment"
                />
              </label>
              <div className="ex-dialog-fields">
                <label>
                  Term
                  <div className="ex-select-control">
                    <select
                      required
                      value={termId}
                      onChange={(event) => setTermId(event.target.value)}
                    >
                      <option value="">Select term</option>
                      {terms.map((term) => (
                        <option key={term.id} value={term.id}>
                          {term.name.replace("_", " ")} · {term.start_date.slice(0, 4)}
                        </option>
                      ))}
                    </select>
                    <img src={chevronIcon} alt="" />
                  </div>
                </label>
                <label>
                  Class
                  <div className="ex-select-control">
                    <select
                      required
                      value={classId}
                      onChange={(event) => setClassId(event.target.value)}
                    >
                      <option value="">Select class</option>
                      {classes.map((schoolClass) => (
                        <option key={schoolClass.id} value={schoolClass.id}>
                          {schoolClass.name}
                        </option>
                      ))}
                    </select>
                    <img src={chevronIcon} alt="" />
                  </div>
                </label>
              </div>
              <p className="ex-dialog-hint">
                Subjects and teachers will be added from the class timetable.
              </p>
              {error && <p className="ex-dialog-error" role="alert">{error}</p>}
              <footer className="ex-dialog-actions">
                <button
                  type="button"
                  className="ex-button ex-cancel-button"
                  onClick={() => setCreateDialogOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ex-button ex-create-button"
                  disabled={busy}
                >
                  {busy ? "Creating…" : "Create examination"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {releaseConfirmationOpen && isAdmin && selectedExam && (
        <div
          className="ex-dialog-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setReleaseConfirmationOpen(false);
            }
          }}
        >
          <section
            className="ex-dialog ex-release-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ex-release-dialog-title"
          >
            <header className="ex-dialog-header">
              <div>
                <h2 id="ex-release-dialog-title">Release class results?</h2>
                <p className="ex-release-confirm-name">
                  {selectedExam.title} · {selectedExam.class_name}
                </p>
              </div>
              <button
                type="button"
                className="ex-dialog-close"
                onClick={() => setReleaseConfirmationOpen(false)}
                disabled={busy}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </header>
            <p className="ex-release-confirm-description">
              All {selectedExam.subject_count} subjects have been submitted.
              Releasing will make these results available to this class.
            </p>
            <div className="ex-release-confirm-summary">
              <strong>
                {selectedExam.student_count} students · {selectedExam.subject_count}{" "}
                subjects
              </strong>
              <span>{selectedExam.term_label}</span>
            </div>
            <label className="ex-release-confirm-rankings">
              <input
                type="checkbox"
                checked={includeRankings}
                onChange={(event) => setIncludeRankings(event.target.checked)}
              />
              Include student rankings in released results
            </label>
            {error && <p className="ex-dialog-error" role="alert">{error}</p>}
            <footer className="ex-dialog-actions">
              <button
                type="button"
                className="ex-button ex-cancel-button"
                onClick={() => setReleaseConfirmationOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ex-button ex-create-button"
                onClick={handleRelease}
                disabled={busy || !isSelectedExamComplete}
              >
                {busy ? "Releasing…" : "Release results"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

export default Examinations;
