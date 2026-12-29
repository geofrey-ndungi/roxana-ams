import Breadcrumbs from "../../../components/Breadcrumbs";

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

export default AdminResultsBreadcrumb;
