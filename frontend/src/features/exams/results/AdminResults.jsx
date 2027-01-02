import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import AlertDialog from "../../../components/AlertDialog";
import PageSkeleton from "../../../components/PageSkeleton";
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
  const { t } = useTranslation();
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
          errorMessage(requestError, i18next.t("results.classesFailed")),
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
    setEditingGroup(null);
    setDialog("form");
  };
  const openEditDialog = (group) => {
    setError("");
    setEditingGroup(group);
    setDialog("form");
  };
  const openReleaseDialog = (name) => {
    setError("");
    setIncludeRankings(false);
    setDialog(name);
  };

  const saveExam = (data, examId) =>
    runAction(
      examId ? t("results.saveFailed") : t("results.createFailed"),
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
          showNotice(t("results.updated"));
        } else {
          showNotice(t("results.createdFor", { count: saved.length }));
        }
        await reload();
      }
    );

  const handleSubmitForm = async (data) => {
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
        title: t("results.askSave"),
        message: changes.warning,
        confirmLabel: t("common.saveChanges"),
        action: () => saveExam(data, examId),
      });
    } else {
      await saveExam(data, examId);
    }
  };

  const deleteGroup = (group) =>
    runAction(t("results.deleteFailed"), async () => {
      await api.delete(`/examinations/${group.exams[0].id}/`);
      openList();
      showNotice(t("results.deleted"));
      await reload();
    });

  const askDeleteGroup = (group) =>
    setConfirmation({
      title: t("results.askDelete", {
        exam: shortTitle(group),
        term: group.term,
      }),
      message: t("results.deleteMarks", { count: group.exams.length }),
      confirmLabel: t("common.delete"),
      action: () => deleteGroup(group),
    });

  const handleConfirm = () => {
    setConfirmation(null);
    confirmation.action();
  };

  const releaseExams = (exams) =>
    runAction(t("results.releaseFailed"), async () => {
      for (const exam of exams) {
        await api.post(`/examinations/${exam.id}/release/`, {
          include_rankings: includeRankings,
        });
      }
      setDialog(null);
      showNotice(t("results.didRelease"));
      await reload();
    });

  let toRelease = [];
  if (dialog === "release-exam" && selectedGroup) toRelease = selectedGroup.exams;
  if (dialog === "release-class" && classExam) toRelease = [classExam];
  toRelease = toRelease.filter((exam) => isExamComplete(exam) && !exam.released_at);

  // The dialogs show the error themselves.
  const isErrorInDialog = dialog || confirmation;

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
        onRelease={() => openReleaseDialog("release-exam")}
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
    content = (
      <PageSkeleton label={t("results.loadingExam")} cards={[110, 420]} />
    );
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
          group={editingGroup}
          groups={groups}
          terms={terms}
          classes={classes}
          error={error}
          busy={busy}
          onChange={() => setError("")}
          onSubmit={handleSubmitForm}
          onClose={closeDialog}
        />
      )}

      {confirmation && (
        <AlertDialog
          title={confirmation.title}
          text={t("results.cantUndo", { message: confirmation.message })}
          left={{
            label: t("common.cancel"),
            onClick: () => setConfirmation(null),
          }}
          right={{
            label: confirmation.confirmLabel,
            onClick: handleConfirm,
            isDanger: true,
          }}
          onClose={() => setConfirmation(null)}
        />
      )}

      {toRelease.length > 0 && (
        <ReleaseDialog
          exams={toRelease}
          includeRankings={includeRankings}
          onIncludeRankingsChange={setIncludeRankings}
          error={error}
          busy={busy}
          onConfirm={() => releaseExams(toRelease)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

export default AdminResults;
