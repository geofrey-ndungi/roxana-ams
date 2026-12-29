import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../../api/axios";
import AdminClassResults from "./AdminClassResults";
import AdminExamClasses from "./AdminExamClasses";
import AdminExamList from "./AdminExamList";
import AdminResultsBreadcrumb from "./AdminResultsBreadcrumb";
import ConfirmDialog from "./ConfirmDialog";
import ExamFormDialog from "./ExamFormDialog";
import ExamNotFound from "./ExamNotFound";
import ReleaseDialog from "./ReleaseDialog";
import useClassRoster from "./useClassRoster";
import useExamAction from "./useExamAction";
import useExaminations from "./useExaminations";
import useExamResult from "./useExamResult";
import {
  EXAM_RESULTS_PATH,
  checkExamChanges,
  errorMessage,
  getExamGroupKey,
  groupExaminations,
  isExamComplete,
} from "./examHelpers";

// The address decides the screen: all examinations, one examination's classes,
// or one class.
function AdminResults() {
  const navigate = useNavigate();
  const { examId: routeExamId, classExamId: routeClassExamId } = useParams();
  let screen = "list";
  if (routeExamId) screen = "classes";
  if (routeClassExamId) screen = "class";

  const { examinations, loading, error, setError, reload } = useExaminations();
  const { busy, notice, showNotice, runAction } = useExamAction(setError);
  const [terms, setTerms] = useState([]);
  const [classes, setClasses] = useState([]);

  // Kept here so they survive moving between the screens.
  const [filters, setFilters] = useState({
    search: "",
    year: "all",
    status: "all",
  });
  const [studentSearch, setStudentSearch] = useState("");
  const [mobileSubjectId, setMobileSubjectId] = useState("");
  const [showSubmitted, setShowSubmitted] = useState(false);

  // "form", "release-exam", "release-class" or null. A confirmation can open
  // on top of the form, so it is separate.
  const [dialog, setDialog] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [form, setForm] = useState({ title: "", termId: "", classIds: [] });
  const [editingGroup, setEditingGroup] = useState(null);
  const [includeRankings, setIncludeRankings] = useState(false);

  useEffect(() => {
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
  }, [setError]);

  const groups = useMemo(() => groupExaminations(examinations), [examinations]);
  const routeExam = examinations.find((exam) => String(exam.id) === routeExamId);
  const selectedGroup =
    routeExam &&
    groups.find((group) => group.key === getExamGroupKey(routeExam));
  const classExam = examinations.find(
    (exam) => String(exam.id) === routeClassExamId
  );

  const { result, resultExamId } = useExamResult({
    examId: routeClassExamId,
    releasedAt: classExam?.released_at,
    onError: setError,
  });
  const { roster, rosterLoading, resetRoster } = useClassRoster(
    classExam,
    setError
  );

  // Sends addresses that don't match an examination back to one that exists.
  useEffect(() => {
    if (loading || !routeExamId) return;
    if (!routeExam) {
      navigate(EXAM_RESULTS_PATH, { replace: true });
    } else if (
      routeClassExamId &&
      (!classExam || getExamGroupKey(classExam) !== getExamGroupKey(routeExam))
    ) {
      navigate(`${EXAM_RESULTS_PATH}/${routeExam.id}`, { replace: true });
    }
  }, [loading, routeExamId, routeClassExamId, routeExam, classExam, navigate]);

  useEffect(() => {
    if (!dialog && !confirmation) return;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape" || busy) return;
      if (confirmation) {
        setConfirmation(null);
      } else {
        setDialog(null);
        setEditingGroup(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialog, confirmation, busy]);

  const openList = () => navigate(EXAM_RESULTS_PATH);
  const openGroup = (group) => {
    if (group) navigate(`${EXAM_RESULTS_PATH}/${group.exams[0].id}`);
  };
  const changeScreen = (nextScreen) =>
    nextScreen === "list" ? openList() : openGroup(selectedGroup);
  const openClass = (exam) => {
    navigate(
      `${EXAM_RESULTS_PATH}/${selectedGroup.exams[0].id}/classes/${exam.id}`
    );
    resetRoster(exam);
    setStudentSearch("");
    setMobileSubjectId("");
    setError("");
  };

  const closeDialog = () => {
    setDialog(null);
    setEditingGroup(null);
  };
  const openCreateDialog = () => {
    setError("");
    setForm((current) => ({ ...current, title: "", classIds: [] }));
    setEditingGroup(null);
    setDialog("form");
  };
  const openEditDialog = (group) => {
    setError("");
    setForm({
      title: group.title,
      termId: String(group.exams[0].term),
      classIds: group.exams.map((exam) => String(exam.school_class)),
    });
    setEditingGroup(group);
    setDialog("form");
  };
  const openReleaseDialog = (name) => {
    setIncludeRankings(false);
    setDialog(name);
  };

  const changeForm = (changes) => {
    setForm((current) => ({ ...current, ...changes }));
    if (changes.termId && error === "Select a term.") setError("");
  };

  const saveExam = (data, examId) =>
    runAction(
      examId
        ? "Couldn't save the examination changes."
        : "Couldn't create the examination.",
      async () => {
        const { data: saved } = examId
          ? await api.patch(`/examinations/${examId}/`, data)
          : await api.post("/examinations/", data);
        closeDialog();
        if (examId) {
          // Stay on the list when the edit started there
          if (screen !== "list") {
            navigate(`${EXAM_RESULTS_PATH}/${saved[0].id}`);
          }
          showNotice("Examination updated.");
        } else {
          showNotice(
            saved.length === 1
              ? "Examination created. Assigned teachers can now enter marks."
              : `Examination created for ${saved.length} classes. Assigned teachers can now enter marks.`
          );
        }
        await reload();
      }
    );

  const handleSubmitForm = async (event) => {
    event.preventDefault();
    if (!form.termId) {
      setError("Select a term.");
      return;
    }
    if (form.classIds.length === 0) {
      setError("Select at least one class.");
      return;
    }

    const data = {
      title: form.title,
      term: Number(form.termId),
      school_classes: form.classIds.map(Number),
    };
    if (!editingGroup) {
      await saveExam(data);
      return;
    }

    const examId = editingGroup.exams[0].id;
    const changes = checkExamChanges(editingGroup, data);
    if (changes.error) {
      setError(changes.error);
    } else if (changes.warning) {
      setConfirmation({
        title: "Confirm examination changes",
        message: changes.warning,
        confirmLabel: "Save changes",
        action: () => saveExam(data, examId),
      });
    } else {
      await saveExam(data, examId);
    }
  };

  const deleteGroup = (group) =>
    runAction("Couldn't delete the examination.", async () => {
      await api.delete(`/examinations/${group.exams[0].id}/`);
      openList();
      showNotice("Examination and its class results were deleted.");
      await reload();
    });

  const askDeleteGroup = (group) =>
    setConfirmation({
      title: "Delete this examination?",
      message: `This permanently deletes the examination for ${group.exams.length} ${group.exams.length === 1 ? "class" : "classes"}, including all subject assignments, marks, and results.`,
      confirmLabel: "Delete examination",
      action: () => deleteGroup(group),
    });

  const handleConfirm = () => {
    setConfirmation(null);
    confirmation.action();
  };

  const releaseExams = (exams) =>
    runAction("Couldn't release the results.", async () => {
      for (const exam of exams) {
        await api.post(`/examinations/${exam.id}/release/`, {
          include_rankings: includeRankings,
        });
      }
      setDialog(null);
      showNotice("Results released to students.");
      await reload();
    });

  const releaseDialogProps = {
    includeRankings,
    onIncludeRankingsChange: setIncludeRankings,
    error,
    busy,
    onClose: () => setDialog(null),
  };
  // These dialogs show the error themselves.
  const isErrorInDialog =
    dialog === "form" || dialog === "release-class" || confirmation;

  return (
    <div
      className={`ex-page ex-admin-page ${
        screen === "class" ? "ex-admin-class-page" : ""
      }`}
    >
      <main
        className={`ex-admin-content ${
          screen === "class" ? "ex-admin-class-view" : ""
        }`}
      >
        {error && !isErrorInDialog && (
          <div className="ex-alert ex-alert-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="ex-alert ex-alert-success" role="status">
            {notice}
          </div>
        )}

        {screen === "list" && (
          <AdminExamList
            groups={groups}
            loading={loading}
            failed={Boolean(error)}
            busy={busy}
            filters={filters}
            onFiltersChange={setFilters}
            onNavigate={changeScreen}
            onRetry={reload}
            onCreate={openCreateDialog}
            onOpen={(group) => {
              openGroup(group);
              setError("");
            }}
            onEdit={openEditDialog}
            onDelete={askDeleteGroup}
          />
        )}

        {screen === "classes" && selectedGroup && (
          <AdminExamClasses
            group={selectedGroup}
            busy={busy}
            onNavigate={changeScreen}
            onOpenClass={openClass}
            onEdit={openEditDialog}
            onDelete={askDeleteGroup}
            onRelease={() => {
              setError("");
              openReleaseDialog("release-exam");
            }}
          />
        )}

        {screen === "classes" && !selectedGroup && (
          <>
            <AdminResultsBreadcrumb screen={screen} onNavigate={changeScreen} />
            <ExamNotFound
              title="Examination not found"
              message="This examination is no longer available."
              onBack={openList}
            />
          </>
        )}

        {screen === "class" && classExam && (
          <AdminClassResults
            exam={classExam}
            result={resultExamId === routeClassExamId ? result : null}
            roster={roster}
            rosterLoading={rosterLoading}
            busy={busy}
            studentSearch={studentSearch}
            onStudentSearchChange={setStudentSearch}
            mobileSubjectId={mobileSubjectId}
            onMobileSubjectChange={setMobileSubjectId}
            showSubmitted={showSubmitted}
            onToggleSubmitted={() => setShowSubmitted((visible) => !visible)}
            onNavigate={changeScreen}
            onRelease={() => openReleaseDialog("release-class")}
          />
        )}

        {screen === "class" && !classExam && (
          <ExamNotFound
            title="Class not found"
            message="This class examination is no longer available."
            onBack={openList}
          />
        )}
      </main>

      {dialog === "form" && (
        <ExamFormDialog
          isEditing={Boolean(editingGroup)}
          form={form}
          terms={terms}
          classes={classes}
          error={error}
          busy={busy}
          onChange={changeForm}
          onSubmit={handleSubmitForm}
          onClose={closeDialog}
        />
      )}

      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          message={confirmation.message}
          confirmLabel={confirmation.confirmLabel}
          busy={busy}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmation(null)}
        />
      )}

      {dialog === "release-exam" && selectedGroup && (
        <ReleaseDialog
          {...releaseDialogProps}
          title="Release results?"
          name={`${selectedGroup.title} · ${selectedGroup.term}`}
          description="All subjects have been submitted. Releasing will make these results available to students."
          summary={`${
            selectedGroup.exams.filter((exam) => !exam.released_at).length
          } of ${selectedGroup.exams.length} classes will be released`}
          term={selectedGroup.term}
          onConfirm={() =>
            releaseExams(
              selectedGroup.exams.filter(
                (exam) => isExamComplete(exam) && !exam.released_at
              )
            )
          }
        />
      )}

      {dialog === "release-class" && classExam && (
        <ReleaseDialog
          {...releaseDialogProps}
          title="Release class results?"
          name={`${classExam.title} · ${classExam.class_name}`}
          description={`All ${classExam.subject_count} subjects have been submitted. Releasing will make these results available to this class.`}
          summary={`${classExam.student_count} students · ${classExam.subject_count} subjects`}
          term={classExam.term_label}
          canRelease={isExamComplete(classExam)}
          onConfirm={() => releaseExams([classExam])}
        />
      )}
    </div>
  );
}

export default AdminResults;
