import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../../api/axios";
import AlertDialog from "../../../components/AlertDialog";
import PageSkeleton from "../../../components/PageSkeleton";
import { plural } from "../../../utils/format";
import { examName } from "../examAnalytics";
import AdminClassResults from "./AdminClassResults";
import AdminExamClasses from "./AdminExamClasses";
import AdminExamList from "./AdminExamList";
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
  shortTitle,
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
        setError(
          errorMessage(requestError, "Couldn't load classes and terms.")
        );
      });
  }, [setError]);

  const groups = useMemo(() => groupExaminations(examinations), [examinations]);
  const routeExam = examinations.find(
    (exam) => String(exam.id) === routeExamId
  );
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
  const { roster, rosterReady } = useClassRoster(classExam, setError);
  const resultReady = resultExamId === routeClassExamId;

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

  const openList = () => navigate(EXAM_RESULTS_PATH);
  const openGroup = (group) => {
    if (group) navigate(`${EXAM_RESULTS_PATH}/${group.exams[0].id}`);
  };
  const openClass = (exam) => {
    navigate(
      `${EXAM_RESULTS_PATH}/${selectedGroup.exams[0].id}/classes/${exam.id}`
    );
    setStudentSearch("");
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
        title: "Save these changes?",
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
      title: `Delete ${shortTitle(group)}, ${group.term}?`,
      message: `The marks of ${plural(group.exams.length, "class", "classes")} will be deleted.`,
      confirmLabel: "Delete",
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

  let content;
  if (screen === "list") {
    content = (
      <AdminExamList
        groups={groups}
        loading={loading}
        failed={Boolean(error)}
        busy={busy}
        filters={filters}
        onFiltersChange={setFilters}
        onRetry={reload}
        onCreate={openCreateDialog}
        onOpen={(group) => {
          openGroup(group);
          setError("");
        }}
        onEdit={openEditDialog}
        onDelete={askDeleteGroup}
      />
    );
  } else if (screen === "classes" && selectedGroup) {
    content = (
      <AdminExamClasses
        group={selectedGroup}
        busy={busy}
        onBack={openList}
        onOpenClass={openClass}
        onEdit={openEditDialog}
        onDelete={askDeleteGroup}
        onRelease={() => {
          setError("");
          openReleaseDialog("release-exam");
        }}
      />
    );
  } else if (screen === "class" && classExam) {
    content = (
      <AdminClassResults
        key={classExam.id}
        exam={classExam}
        marks={resultReady ? result.marks : []}
        roster={roster}
        loading={!error && !(resultReady && rosterReady)}
        busy={busy}
        studentSearch={studentSearch}
        onStudentSearchChange={setStudentSearch}
        onBack={() => openGroup(selectedGroup)}
        onRelease={() => openReleaseDialog("release-class")}
      />
    );
  } else if (loading) {
    content = <PageSkeleton label="Loading examination" cards={[110, 420]} />;
  } else {
    content = <ExamNotFound onBack={openList} />;
  }

  return (
    <div className="ui-page">
      {error && !isErrorInDialog && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="ui-notice" role="status">
          {notice}
        </p>
      )}

      {content}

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
        <AlertDialog
          title={confirmation.title}
          text={`${confirmation.message} You can’t undo this.`}
          left={{ label: "Cancel", onClick: () => setConfirmation(null) }}
          right={{
            label: confirmation.confirmLabel,
            onClick: handleConfirm,
            isDanger: true,
          }}
          onClose={() => setConfirmation(null)}
        />
      )}

      {dialog === "release-exam" && selectedGroup && (
        <ReleaseDialog
          {...releaseDialogProps}
          name={examName(selectedGroup.title, selectedGroup.term)}
          message={`Students in ${selectedGroup.exams
            .filter((exam) => !exam.released_at)
            .map((exam) => exam.class_name)
            .join(", ")} will see their results.`}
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
          name={examName(classExam.title, classExam.term_label)}
          message={`${plural(classExam.student_count, "student")} in ${classExam.class_name} will see their results.`}
          canRelease={isExamComplete(classExam)}
          onConfirm={() => releaseExams([classExam])}
        />
      )}
    </div>
  );
}

export default AdminResults;
