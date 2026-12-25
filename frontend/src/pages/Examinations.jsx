import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { StudentAvatar } from "../components/StudentCard";
import {
  Check,
  ChevronDown,
  LockKeyhole,
  X,
} from "lucide-react";
import api from "../api/axios";
import Breadcrumbs from "../components/Breadcrumbs";
import addIcon from "../assets/examinations/add.svg";
import examDeleteIcon from "../assets/examinations/exam-delete.svg";
import examDetailDeleteIcon from "../assets/examinations/exam-detail-delete.svg";
import examDetailEditIcon from "../assets/examinations/exam-detail-edit.svg";
import examEditIcon from "../assets/examinations/exam-edit.svg";
import examExportIcon from "../assets/examinations/exam-export.svg";
import examForwardIcon from "../assets/examinations/exam-forward.svg";
import examSubmittedCheckIcon from "../assets/examinations/exam-submitted-check.svg";
import examSortIcon from "../assets/examinations/exam-sort.svg";
import searchIcon from "../assets/examinations/search.svg";
import "./Examinations.css";

const errorMessage = (error, fallback) =>
  error.response?.data?.detail || fallback;

const getExamGroupKey = (exam) =>
  `${exam.term ?? exam.term_label}:${exam.title.trim()}`;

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

const csvCell = (value) => {
  const text = String(value ?? "");
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
};

function CustomDropdown({
  value,
  options,
  onChange,
  label,
  placeholder = "Select an option",
  disabled = false,
  required = false,
  invalid = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef(null);
  const listboxId = useId();
  const selectedIndex = options.findIndex(
    (option) => String(option.value) === String(value)
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  useEffect(
    () => () => clearTimeout(typeaheadTimerRef.current),
    []
  );

  const openMenu = (index = selectedIndex >= 0 ? selectedIndex : 0) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const selectOption = (option) => {
    if (option.disabled) return;
    onChange(String(option.value));
    typeaheadRef.current = "";
    clearTimeout(typeaheadTimerRef.current);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (disabled || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((index) => (index + 1) % options.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      } else {
        setActiveIndex((index) => (index - 1 + options.length) % options.length);
      }
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) {
        selectOption(options[activeIndex]);
      } else {
        openMenu();
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (
      event.key.length === 1 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      const character = event.key.toLocaleLowerCase();
      const previous = typeaheadRef.current;
      const query =
        previous && [...previous].every((item) => item === character)
          ? character
          : previous + character;
      typeaheadRef.current = query;
      const matchIndex = options.findIndex((option) =>
        option.label.toLocaleLowerCase().startsWith(query)
      );
      if (matchIndex >= 0) {
        event.preventDefault();
        setActiveIndex(matchIndex);
        setOpen(true);
      }
      clearTimeout(typeaheadTimerRef.current);
      typeaheadTimerRef.current = setTimeout(() => {
        typeaheadRef.current = "";
      }, 700);
    }
  };

  return (
    <div
      className={`ex-dropdown ${className}`.trim()}
      ref={rootRef}
    >
      <button
        type="button"
        className={`ex-dropdown-trigger ${open ? "is-open" : ""} ${
          invalid ? "is-invalid" : ""
        }`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        disabled={disabled || options.length === 0}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={!selectedOption ? "is-placeholder" : ""}>
          {selectedOption?.label || placeholder}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="ex-dropdown-menu"
          id={listboxId}
          role="listbox"
          aria-label={`${label} options`}
        >
          {options.map((option, index) => {
            const selected = index === selectedIndex;
            return (
              <button
                type="button"
                role="option"
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
                className={`ex-dropdown-option ${
                  index === activeIndex ? "is-active" : ""
                } ${selected ? "is-selected" : ""}`}
                id={`${listboxId}-option-${index}`}
                key={option.value}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option)}
                disabled={option.disabled}
              >
                <span>{option.label}</span>
                {selected && <Check size={15} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AdminResultsBreadcrumb({
  screen,
  selectedGroup,
  selectedExam,
  onNavigate,
}) {
  const segments = [
    { label: "Examinations", onClick: () => onNavigate("list") },
  ];

  if (screen === "list") {
    segments.push({ label: "Results", current: true });
  } else {
    segments.push({
      label: "Results",
      onClick: () => onNavigate("list"),
    });

    if (screen === "classes") {
      segments.push({
        label: selectedGroup?.title || "Examination",
        current: true,
      });
    } else if (screen === "class" && selectedExam) {
      segments.push({
        label: selectedExam.title,
        onClick: () => onNavigate("classes"),
      });
      segments.push({
        label: selectedExam.class_name,
        current: true,
      });
    }
  }

  return <Breadcrumbs items={segments} />;
}

function Examinations() {
  const { user } = useOutletContext();
  const [examinations, setExaminations] = useState([]);
  const [examinationsLoading, setExaminationsLoading] = useState(true);
  const [terms, setTerms] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [adminScreen, setAdminScreen] = useState("list");
  const [selectedGroupKey, setSelectedGroupKey] = useState("");
  const [detailClassExamId, setDetailClassExamId] = useState("");
  const [examSearch, setExamSearch] = useState("");
  const [examStatusFilter, setExamStatusFilter] = useState("all");
  const [adminRoster, setAdminRoster] = useState([]);
  const [adminRosterExamId, setAdminRosterExamId] = useState("");
  const [adminRosterLoading, setAdminRosterLoading] = useState(false);
  const [mobileSubjectId, setMobileSubjectId] = useState("");
  const [showSubmittedSubjects, setShowSubmittedSubjects] = useState(false);
  const [results, setResults] = useState(null);
  const [resultsExamId, setResultsExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [roster, setRoster] = useState([]);
  const [rosterSubjectId, setRosterSubjectId] = useState("");
  const [scores, setScores] = useState({});
  const [title, setTitle] = useState("");
  const [termId, setTermId] = useState("");
  const [classIds, setClassIds] = useState([]);
  const [editingGroup, setEditingGroup] = useState(null);
  const [destructiveAction, setDestructiveAction] = useState(null);
  const [includeRankings, setIncludeRankings] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [releaseConfirmationOpen, setReleaseConfirmationOpen] = useState(false);
  const [groupReleaseConfirmationOpen, setGroupReleaseConfirmationOpen] =
    useState(false);
  const [includeGroupRankings, setIncludeGroupRankings] = useState(false);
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
    if (
      !createDialogOpen &&
      !releaseConfirmationOpen &&
      !groupReleaseConfirmationOpen &&
      !destructiveAction
    ) {
      return;
    }
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        if (destructiveAction) {
          setDestructiveAction(null);
        } else {
          setCreateDialogOpen(false);
          setEditingGroup(null);
          setReleaseConfirmationOpen(false);
          setGroupReleaseConfirmationOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    createDialogOpen,
    releaseConfirmationOpen,
    groupReleaseConfirmationOpen,
    destructiveAction,
    busy,
  ]);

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
  const selectedGroupExam =
    selectedGroup?.exams.find(
      (exam) => String(exam.id) === String(detailClassExamId)
    ) ||
    selectedGroup?.exams[0] ||
    null;
  const pendingGroupExams =
    selectedGroup?.exams.filter((exam) => !exam.released_at) || [];
  const groupReadyToRelease =
    pendingGroupExams.length > 0 &&
    pendingGroupExams.every(
      (exam) =>
        Number(exam.subject_count) > 0 &&
        exam.submitted_count === exam.subject_count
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

  const saveExam = async (payload) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = payload.examId
        ? await api.patch(`/examinations/${payload.examId}/`, payload.data)
        : await api.post("/examinations/", payload.data);
      const savedExaminations = response.data;
      const firstSavedExam = savedExaminations[0];
      setTitle("");
      setClassIds([]);
      setCreateDialogOpen(false);
      setEditingGroup(null);
      setSelectedId(String(firstSavedExam.id));
      if (payload.examId) {
        setAdminScreen("classes");
        setSelectedGroupKey(getExamGroupKey(firstSavedExam));
        setDetailClassExamId(String(firstSavedExam.id));
        showNotice("Examination updated.");
      } else {
        showNotice(
          savedExaminations.length === 1
            ? "Examination created. Assigned teachers can now enter marks."
            : `Examination created for ${savedExaminations.length} classes. Assigned teachers can now enter marks.`
        );
      }
      await loadExaminations();
      setSelectedId(String(firstSavedExam.id));
      if (payload.examId) {
        setSelectedGroupKey(getExamGroupKey(firstSavedExam));
        setDetailClassExamId(String(firstSavedExam.id));
      }
    } catch (requestError) {
      setError(
        errorMessage(
          requestError,
          payload.examId
            ? "Couldn't save the examination changes."
            : "Couldn't create the examination."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExam = async (event) => {
    event.preventDefault();
    if (!termId) {
      setError("Select a term.");
      return;
    }
    if (classIds.length === 0) {
      setError("Select at least one class.");
      return;
    }

    const data = {
      title,
      term: Number(termId),
      school_classes: classIds.map(Number),
    };
    const payload = {
      examId: editingGroup?.exams[0]?.id,
      data,
    };

    if (editingGroup) {
      const targetClassIds = new Set(data.school_classes);
      const removedClasses = editingGroup.exams.filter(
        (exam) => !targetClassIds.has(Number(exam.school_class))
      );
      const termChanged =
        Number(editingGroup.exams[0].term) !== data.term;
      const hasMarks = editingGroup.exams.some((exam) =>
        exam.subjects.some((subject) => Number(subject.student_count) > 0)
      );
      if (termChanged && hasMarks) {
        setError(
          "The term can't be changed after marks have been entered. Create a new examination instead."
        );
        return;
      }

      const hasSubmittedResults = editingGroup.exams.some(
        (exam) =>
          exam.released_at || exam.subjects.some((subject) => subject.submitted)
      );
      const warnings = [];
      if (removedClasses.length) {
        warnings.push(
          `Removing ${removedClasses.map((exam) => exam.class_name).join(", ")} will permanently delete their marks and results.`
        );
      }
      if (termChanged && hasSubmittedResults) {
        warnings.push(
          "Changing the term will rebuild subject assignments and reset submission and release status."
        );
      }
      if (warnings.length) {
        setDestructiveAction({
          type: "save",
          payload,
          title: "Confirm examination changes",
          message: warnings.join(" "),
          confirmLabel: "Save changes",
        });
        return;
      }
    }

    await saveExam(payload);
  };

  const deleteExamGroup = async (group) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/examinations/${group.exams[0].id}/`);
      setSelectedGroupKey("");
      setAdminScreen("list");
      setSelectedId("");
      showNotice("Examination and its class results were deleted.");
      await loadExaminations();
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't delete the examination."));
    } finally {
      setBusy(false);
    }
  };

  const confirmDestructiveAction = async () => {
    if (!destructiveAction) return;
    const action = destructiveAction;
    setDestructiveAction(null);
    if (action.type === "save") {
      await saveExam(action.payload);
    } else {
      await deleteExamGroup(action.group);
    }
  };

  const closeExamDialog = () => {
    setCreateDialogOpen(false);
    setEditingGroup(null);
  };

  const openEditDialog = (group) => {
    setEditingGroup(group);
    setTitle(group.title);
    setTermId(String(group.exams[0].term));
    setClassIds(group.exams.map((exam) => String(exam.school_class)));
    setError("");
    setCreateDialogOpen(true);
  };

  const requestDeleteExamGroup = (group) => {
    setDestructiveAction({
      type: "delete",
      group,
      title: "Delete this examination?",
      message: `This permanently deletes the examination for ${group.exams.length} ${group.exams.length === 1 ? "class" : "classes"}, including all subject assignments, marks, and results.`,
      confirmLabel: "Delete examination",
    });
  };

  const exportExamGroup = async (group) => {
    setBusy(true);
    setError("");
    try {
      const responses = await Promise.all(
        group.exams.map((exam) =>
          api.get("/examination-results/", {
            params: { examination: exam.id },
          })
        )
      );
      const rows = [
        [
          "Examination",
          "Term",
          "Class",
          "Student",
          "Subject",
          "Score",
          "Maximum score",
          "Percentage",
          "Grade",
          "Points",
        ],
        ...responses.flatMap((response, index) =>
          response.data.marks.map((mark) => [
            group.title,
            group.term,
            group.exams[index].class_name,
            mark.student_name,
            mark.subject_name,
            mark.score,
            mark.max_score,
            mark.percentage,
            mark.grade,
            mark.points,
          ])
        ),
      ];
      const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(
        new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `${group.title.replace(/[^a-z0-9-_]+/gi, "-")}-results.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(errorMessage(requestError, "Couldn't export the examination results."));
    } finally {
      setBusy(false);
    }
  };

  const releaseExamGroup = async (group) => {
    const examsToRelease = group.exams.filter((exam) => !exam.released_at);
    if (
      examsToRelease.length === 0 ||
      examsToRelease.some(
        (exam) =>
          !Number(exam.subject_count) ||
          exam.submitted_count !== exam.subject_count
      )
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    const outcomes = await Promise.allSettled(
      examsToRelease.map((exam) =>
        api.post(`/examinations/${exam.id}/release/`, {
          include_rankings: includeGroupRankings,
        })
      )
    );
    setGroupReleaseConfirmationOpen(false);
    await loadExaminations();

    const releasedCount = outcomes.filter(
      (outcome) => outcome.status === "fulfilled"
    ).length;
    const failedCount = outcomes.length - releasedCount;
    if (failedCount) {
      setError(
        releasedCount
          ? `Results were released for ${releasedCount} class${releasedCount === 1 ? "" : "es"}, but ${failedCount} class${failedCount === 1 ? "" : "es"} could not be released. Refresh and review the class statuses.`
          : errorMessage(
              outcomes.find((outcome) => outcome.status === "rejected")?.reason,
              "Couldn't release the examination results."
            )
      );
    } else {
      showNotice(
        `Results released for ${releasedCount} class${releasedCount === 1 ? "" : "es"}.`
      );
    }
    setBusy(false);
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
    setShowSubmittedSubjects(false);
    setIncludeRankings(false);
    setError("");
  };

  const handleClassRowClick = (exam, event) => {
    if (
      event.target instanceof Element &&
      event.target.closest("button")
    ) {
      return;
    }
    openAdminClass(exam);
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
  const pendingClassSubjects = selectedClassMarks.filter(
    (subject) => !subject.submitted
  );
  const submittedClassSubjects = selectedClassMarks.filter(
    (subject) => subject.submitted
  );
  const submittedSubjectsPanelId = useId();
  const renderSubmissionSubjectGrid = (subjects) => (
    <div className="ex-admin-subject-grid">
      {subjects.map((subject) => (
        <article key={subject.id}>
          <strong title={subject.subject_name}>{subject.subject_name}</strong>
          <span title={subject.teacher_name}>{subject.teacher_name}</span>
        </article>
      ))}
    </div>
  );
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
      {isAdmin ? (
        <main
          className={`ex-admin-content ${
            adminScreen === "class" ? "ex-admin-class-view" : ""
          }`}
        >
          {error &&
            !releaseConfirmationOpen &&
            !groupReleaseConfirmationOpen &&
            !createDialogOpen &&
            !destructiveAction && (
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
              <AdminResultsBreadcrumb
                screen={adminScreen}
                onNavigate={setAdminScreen}
              />
              <header className="ex-admin-heading">
                <div>
                  <h1>Examination results</h1>
                </div>
                <button
                  type="button"
                  className="ex-button ex-create-button ex-admin-create"
                  onClick={() => {
                    setError("");
                    setTitle("");
                    setTermId("");
                    setEditingGroup(null);
                    setClassIds([]);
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
                    ["all", "All statuses", examGroups.length],
                    [
                      "released",
                      "Results released",
                      examGroups.filter((group) => group.isReleased).length,
                    ],
                    [
                      "pending",
                      "Pending",
                      examGroups.filter((group) => !group.isReleased).length,
                    ],
                  ].map(([value, label, count]) => (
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
                      <span className="ex-admin-filter-count">{count}</span>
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
                      <table className="ex-admin-table ex-admin-results-table">
                        <thead>
                          <tr>
                            <th>Exam name</th>
                            <th>Academic year / term</th>
                            <th>
                              <span className="ex-admin-sort-heading">
                                Date created
                                <img src={examSortIcon} alt="" />
                              </span>
                            </th>
                            <th>Status</th>
                            <th><span className="sr-only">Actions</span></th>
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
                                    setDetailClassExamId(
                                      String(group.exams[0]?.id || "")
                                    );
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
                                <span className="ex-admin-row-actions">
                                  <button
                                    type="button"
                                    className="ex-admin-icon-action"
                                    aria-label={`Edit ${group.title}`}
                                    title="Edit examination"
                                    onClick={() => openEditDialog(group)}
                                  >
                                    <img src={examEditIcon} alt="" />
                                  </button>
                                  <button
                                    type="button"
                                    className="ex-admin-icon-action ex-admin-icon-danger"
                                    aria-label={`Delete ${group.title}`}
                                    title="Delete examination"
                                    onClick={() => requestDeleteExamGroup(group)}
                                  >
                                    <img src={examDeleteIcon} alt="" />
                                  </button>
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="ex-admin-list-footer">
                       {filteredExamGroups.length} of {examGroups.length}{" "}
                      examinations
                    </p>
                  </>
                )}
              </section>
            </>
          )}

          {adminScreen === "classes" && (
            <>
              <AdminResultsBreadcrumb
                screen={adminScreen}
                selectedGroup={selectedGroup}
                onNavigate={setAdminScreen}
              />
              {selectedGroup ? (
                <>
                  <header className="ex-admin-detail-heading ex-admin-group-heading">
                    <div>
                      <div className="ex-admin-group-title">
                        <h1>{selectedGroup.title}</h1>
                        <span
                          className={`ex-admin-status ${
                            selectedGroup.isReleased
                              ? "is-released"
                              : "is-pending"
                          }`}
                        >
                          {selectedGroup.isReleased ? "Released" : "Pending"}
                        </span>
                      </div>
                      <p>
                        {selectedGroup.term} · Created{" "}
                        {formatExamDate(selectedGroup.createdAt)}
                      </p>
                    </div>
                    <div className="ex-admin-group-actions">
                      <button
                        type="button"
                        className="ex-admin-pill-button"
                        disabled={busy}
                        onClick={() => exportExamGroup(selectedGroup)}
                      >
                        <img src={examExportIcon} alt="" />
                        Export
                      </button>
                      <button
                        type="button"
                        className="ex-admin-pill-button"
                        disabled={busy}
                        onClick={() => openEditDialog(selectedGroup)}
                      >
                        <img src={examDetailEditIcon} alt="" />
                        Edit exam
                      </button>
                      <button
                        type="button"
                        className="ex-admin-pill-button ex-admin-danger-button"
                        disabled={busy}
                        onClick={() => requestDeleteExamGroup(selectedGroup)}
                      >
                        <img src={examDetailDeleteIcon} alt="" />
                        Delete exam
                      </button>
                      <button
                        type="button"
                        className="ex-admin-pill-button ex-admin-release-group-button"
                        disabled={busy || !groupReadyToRelease}
                        onClick={() => {
                          setIncludeGroupRankings(false);
                          setGroupReleaseConfirmationOpen(true);
                        }}
                      >
                        Release results
                      </button>
                    </div>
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
                    </section>
                  ) : (
                    <>
                      <div className="ex-admin-group-panels">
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
                                    <tr
                                      key={exam.id}
                                      onClick={(event) =>
                                        handleClassRowClick(exam, event)
                                      }
                                    >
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
                                        <span className="ex-admin-submission-progress">
                                          {exam.submitted_count} of {exam.subject_count}
                                          <span
                                            className="ex-admin-progress-track"
                                            aria-label={`${exam.submitted_count} of ${exam.subject_count} subjects submitted`}
                                          >
                                            <span
                                              style={{
                                                width: `${
                                                  exam.subject_count
                                                    ? (exam.submitted_count /
                                                        exam.subject_count) *
                                                      100
                                                    : 0
                                                }%`,
                                              }}
                                            />
                                          </span>
                                        </span>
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
                                          className="ex-admin-row-action ex-admin-class-open-action"
                                          onClick={() => openAdminClass(exam)}
                                          aria-label={`Open ${exam.class_name} results`}
                                        >
                                          <img src={examForwardIcon} alt="" />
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
                                  onClick={(event) =>
                                    handleClassRowClick(exam, event)
                                  }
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
                                      className="ex-admin-row-action ex-admin-class-open-action"
                                      onClick={() => openAdminClass(exam)}
                                      aria-label={`Open ${exam.class_name} results`}
                                    >
                                      <img src={examForwardIcon} alt="" />
                                    </button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </section>

                        <section
                          className="ex-admin-subjects-card"
                          aria-labelledby="ex-admin-subjects-heading"
                        >
                          <div className="ex-admin-subjects-heading">
                            <h2 id="ex-admin-subjects-heading">Marks by subject</h2>
                            {selectedGroupExam && (
                              <CustomDropdown
                                label="Select class for subject marks"
                                value={String(selectedGroupExam.id)}
                                options={selectedGroup.exams.map((exam) => ({
                                  value: String(exam.id),
                                  label: exam.class_name,
                                }))}
                                onChange={setDetailClassExamId}
                                className="ex-admin-class-dropdown"
                              />
                            )}
                          </div>
                          {selectedGroupExam?.subjects.length ? (
                            <div className="ex-admin-subject-status-list">
                              {selectedGroupExam.subjects.map((subject) => (
                                <div
                                  className="ex-admin-subject-status"
                                  key={subject.id}
                                >
                                  <span
                                    className={`ex-admin-subject-indicator ${
                                      subject.submitted ? "is-submitted" : ""
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {subject.submitted && (
                                      <img src={examSubmittedCheckIcon} alt="" />
                                    )}
                                  </span>
                                  <span className="ex-admin-subject-name">
                                    {subject.subject_name}
                                  </span>
                                  <span
                                    className={`ex-admin-subject-state ${
                                      subject.submitted ? "is-submitted" : ""
                                    }`}
                                  >
                                    {subject.submitted
                                      ? "Submitted"
                                      : "Awaiting marks"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="ex-admin-no-subjects">
                              No subject assignments are available for this class.
                            </p>
                          )}
                          <p className="ex-admin-subjects-note">
                            Results can be released once every class has submitted
                            marks for all subjects.
                          </p>
                        </section>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <section className="ex-admin-empty ex-admin-list-card">
                  <h2>Examination not found</h2>
                  <p>This examination is no longer available.</p>
                </section>
              )}
            </>
          )}

          {adminScreen === "class" && selectedExam && (
            <>
              <AdminResultsBreadcrumb
                screen={adminScreen}
                selectedExam={selectedExam}
                onNavigate={setAdminScreen}
              />
              <header className="ex-admin-detail-heading ex-admin-class-heading">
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
                        ? "All subject marks are in and ready to release."
                        : pendingSubjects.length
                          ? `Results can be released once the other ${
                              pendingSubjects.length
                            } ${pendingSubjects.length === 1 ? "is" : "are"} in.`
                          : "No subject submissions are available for this class yet."}
                  </p>
                </div>
                <button
                  type="button"
                  className="ex-button ex-release-button"
                  disabled={
                    Boolean(selectedExam.released_at) ||
                    !isSelectedExamComplete ||
                    busy
                  }
                  onClick={() => {
                    setIncludeRankings(false);
                    setReleaseConfirmationOpen(true);
                  }}
                >
                  {selectedExam.released_at
                    ? "Results released"
                    : "Release results"}
                </button>
              </section>

              <section className="ex-admin-submissions-card">
                <div className="ex-admin-card-heading">
                  <h2>Subject submissions</h2>
                </div>
                {selectedClassMarks.length ? (
                  <>
                    <section className="ex-admin-submission-group">
                      <h3 className="ex-admin-submission-group-heading">
                        Pending ({pendingClassSubjects.length})
                      </h3>
                      {renderSubmissionSubjectGrid(pendingClassSubjects)}
                    </section>
                    <section className="ex-admin-submission-group ex-admin-submitted-group">
                      <h3 className="ex-admin-submission-group-heading">
                        <button
                          type="button"
                          className="ex-admin-submission-toggle"
                          aria-expanded={showSubmittedSubjects}
                          aria-controls={submittedSubjectsPanelId}
                          disabled={!submittedClassSubjects.length}
                          onClick={() =>
                            setShowSubmittedSubjects((visible) => !visible)
                          }
                        >
                          <ChevronDown
                            aria-hidden="true"
                            className={
                              showSubmittedSubjects ? "is-expanded" : ""
                            }
                          />
                          <span>
                            Submitted ({submittedClassSubjects.length})
                          </span>
                        </button>
                      </h3>
                      <div
                        id={submittedSubjectsPanelId}
                        className={`ex-admin-submission-panel ${
                          showSubmittedSubjects ? "is-open" : ""
                        }`}
                        aria-hidden={!showSubmittedSubjects}
                      >
                        <div className="ex-admin-submission-panel-inner">
                          {renderSubmissionSubjectGrid(submittedClassSubjects)}
                        </div>
                      </div>
                    </section>
                  </>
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
                  <CustomDropdown
                    label="Choose subject"
                    value={activeMobileSubjectId}
                    options={selectedClassMarks.map((subject) => ({
                      value: String(subject.subject),
                      label: `Subject: ${subject.subject_name}`,
                    }))}
                    onChange={setMobileSubjectId}
                    className="ex-admin-mobile-subject-dropdown"
                  />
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
                              <div className="ex-admin-student-identity">
                                <StudentAvatar
                                  name={student.student_name}
                                  photo={student.photo}
                                  size="small"
                                />
                                <span className="ex-admin-student-name">
                                  {student.student_name}
                                </span>
                              </div>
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
            <CustomDropdown
              className="ex-select-control"
              label="Examination"
              value={selectedId}
              options={examinations.map((exam) => ({
                value: String(exam.id),
                label: `${exam.title} · ${exam.class_name} · ${exam.term_label}`,
              }))}
              onChange={(value) => {
                setSelectedId(value);
                setSubjectId("");
                setMarkSubjectId(null);
                setStudentSearch("");
                setIncludeRankings(false);
                setError("");
              }}
            />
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
            <CustomDropdown
              className="ex-select-control"
              label="Subject"
              placeholder="Choose your subject"
              value={subjectId}
              options={selectedExam.subjects.map((subject) => ({
                value: String(subject.id),
                label: `${subject.subject_name}${subject.submitted ? " · Submitted" : ""}`,
              }))}
              onChange={(value) => setSubjectId(value)}
            />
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
                <CustomDropdown
                  className="ex-select-control"
                  label="Filter by subject"
                  placeholder="No subjects"
                  value={activeMarkSubjectId}
                  options={[
                    ...(isStudent || availableMarkSubjects.length > 1
                      ? [{ value: "", label: "All subjects" }]
                      : []),
                    ...availableMarkSubjects.map((subject) => ({
                      value: String(subject.subject),
                      label: subject.subject_name,
                    })),
                  ]}
                  onChange={(value) => setMarkSubjectId(value)}
                />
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
              closeExamDialog();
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
                <h2 id="ex-dialog-title">
                  {editingGroup ? "Edit examination" : "New examination"}
                </h2>
                <p>
                  {editingGroup
                    ? "Update the exam details and classes sitting it."
                    : "Choose the exam name, term, and one or more classes."}
                </p>
              </div>
              <button
                type="button"
                className="ex-dialog-close"
                onClick={closeExamDialog}
                disabled={busy}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </header>
            <form className="ex-dialog-form" onSubmit={handleSaveExam}>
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
                  <CustomDropdown
                    className="ex-select-control"
                    label="Term"
                    placeholder="Select term"
                    required
                    invalid={!termId && Boolean(error)}
                    value={termId}
                    options={terms.map((term) => ({
                      value: String(term.id),
                      label: `${term.name.replace("_", " ")} · ${term.start_date.slice(0, 4)}`,
                    }))}
                    onChange={(value) => {
                      setTermId(value);
                      if (value) setError("");
                    }}
                  />
                </label>
                <fieldset className="ex-class-picker" disabled={busy}>
                  <legend>Classes · {classIds.length} selected</legend>
                  <div className="ex-class-options">
                    {classes.map((schoolClass) => {
                      const classValue = String(schoolClass.id);
                      return (
                        <label className="ex-class-option" key={schoolClass.id}>
                          <input
                            type="checkbox"
                            value={classValue}
                            checked={classIds.includes(classValue)}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              setClassIds((current) =>
                                checked
                                  ? [...current, classValue]
                                  : current.filter((id) => id !== classValue)
                              );
                            }}
                          />
                          <span>{schoolClass.name}</span>
                        </label>
                      );
                    })}
                    {classes.length === 0 && (
                      <p className="ex-class-empty">No eligible classes found.</p>
                    )}
                  </div>
                </fieldset>
              </div>
              <p className="ex-dialog-hint">
                {editingGroup
                  ? "Uncheck a class to remove it. Removed classes lose their exam marks and results."
                  : "Subjects and teachers will be added from the class timetable."}
              </p>
              {error && <p className="ex-dialog-error" role="alert">{error}</p>}
              <footer className="ex-dialog-actions">
                <button
                  type="button"
                  className="ex-button ex-cancel-button"
                  onClick={closeExamDialog}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ex-button ex-create-button"
                  disabled={busy}
                >
                  {busy
                    ? editingGroup
                      ? "Saving…"
                      : "Creating…"
                    : editingGroup
                      ? "Save changes"
                      : "Create examination"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {destructiveAction && isAdmin && (
        <div
          className="ex-dialog-overlay ex-confirmation-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setDestructiveAction(null);
            }
          }}
        >
          <section
            className="ex-dialog ex-confirmation-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ex-confirmation-title"
            aria-describedby="ex-confirmation-message"
          >
            <header className="ex-dialog-header">
              <div>
                <h2 id="ex-confirmation-title">{destructiveAction.title}</h2>
                <p id="ex-confirmation-message">{destructiveAction.message}</p>
              </div>
            </header>
            <p className="ex-confirmation-warning">
              This action cannot be undone.
            </p>
            <footer className="ex-dialog-actions">
              <button
                type="button"
                className="ex-button ex-cancel-button"
                onClick={() => setDestructiveAction(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ex-button ex-delete-button"
                onClick={confirmDestructiveAction}
                disabled={busy}
              >
                {busy ? "Working…" : destructiveAction.confirmLabel}
              </button>
            </footer>
          </section>
        </div>
      )}

      {groupReleaseConfirmationOpen && isAdmin && selectedGroup && (
        <div
          className="ex-dialog-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setGroupReleaseConfirmationOpen(false);
            }
          }}
        >
          <section
            className="ex-dialog ex-release-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ex-group-release-dialog-title"
          >
            <header className="ex-dialog-header">
              <div>
                <h2 id="ex-group-release-dialog-title">Release exam results?</h2>
                <p className="ex-release-confirm-name">
                  {selectedGroup.title} · {pendingGroupExams.length}{" "}
                  {pendingGroupExams.length === 1 ? "class" : "classes"}
                </p>
              </div>
              <button
                type="button"
                className="ex-dialog-close"
                onClick={() => setGroupReleaseConfirmationOpen(false)}
                disabled={busy}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </header>
            <p className="ex-release-confirm-description">
              All subjects have been submitted for each remaining class.
              Releasing will make these results available to their students.
            </p>
            <label className="ex-release-confirm-rankings">
              <input
                type="checkbox"
                checked={includeGroupRankings}
                onChange={(event) =>
                  setIncludeGroupRankings(event.target.checked)
                }
              />
              Include student rankings in released results
            </label>
            {error && <p className="ex-dialog-error" role="alert">{error}</p>}
            <footer className="ex-dialog-actions">
              <button
                type="button"
                className="ex-button ex-cancel-button"
                onClick={() => setGroupReleaseConfirmationOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ex-button ex-create-button"
                onClick={() => releaseExamGroup(selectedGroup)}
                disabled={busy || !groupReadyToRelease}
              >
                {busy ? "Releasing…" : "Release results"}
              </button>
            </footer>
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
