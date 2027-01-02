import { useState } from "react";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import EditPersonDialog from "../students/EditPersonDialog";
import { splitBirth } from "../students/studentForm";
import useStudentForm from "../students/useStudentForm";
import TeacherRows from "./TeacherRows";
import { REQUIRED, TEXT_FIELDS, findWrong, toFormData } from "./teacherForm";

// What the server knows, in the shape of the form
const toForm = (teacher) => ({
  ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, teacher[field] || ""])),
  gender: teacher.gender_code || "",
  birth: splitBirth(teacher.date_of_birth),
  photo: undefined, // not touched yet
  guardians: [], // only students have them
});

// path: where to save it. An administrator's own details have the same fields.
function EditTeacherDialog({
  teacher: saved,
  title = i18next.t("teachers.edit"),
  path = `/teachers/${saved.id}/`,
  onSaved,
  onClose,
}) {
  const { t } = useTranslation();
  const [before] = useState(() => toForm(saved));
  const form = useStudentForm(before, REQUIRED, findWrong);

  const save = async () => {
    const { data } = await api.patch(path, toFormData(form.student));
    onSaved(data);
  };

  return (
    <EditPersonDialog
      title={title}
      savedPhoto={saved.photo}
      before={before}
      form={form}
      onSave={save}
      onClose={onClose}
    >
      <section className="ep-group" aria-label={t("profile.details")}>
        <TeacherRows teacher={form.student} errorOf={form.errorOf} onChange={form.change} />
      </section>
    </EditPersonDialog>
  );
}

export default EditTeacherDialog;
