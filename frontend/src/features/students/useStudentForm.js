import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EMPTY_GUARDIAN, REQUIRED, birthDate, findMissing } from "./studentForm";

// What was filled in about a student, and what is wrong with it. Used by
// "New student" and "Edit student", and by "New teacher" without any guardians.
// findWrong(values): more messages, by field, for what is filled in wrongly.
function useStudentForm(initial, required = REQUIRED, findWrong = () => ({})) {
  const { t } = useTranslation();
  const [student, setStudent] = useState(initial);
  // Messages about what was filled in. Empty fields are worked out below.
  const [errors, setErrors] = useState({});
  // Counts the failed tries. Nothing turns red before the first one.
  const [tries, setTries] = useState(0);
  const formRef = useRef(null);
  const nextKey = useRef(initial.guardians.length);

  const missing = findMissing(student, required);
  const errorOf = (field) =>
    errors[field] || (tries > 0 && missing.fields.includes(field));
  const guardianErrorOf = (key) => (field) =>
    errors.guardians?.[key]?.[field] ||
    (tries > 0 && missing.guardians[key].includes(field));

  const change = (changes) => {
    setStudent((current) => ({ ...current, ...changes }));
    setErrors((current) => {
      const rest = { ...current };
      ["form", ...Object.keys(changes)].forEach((field) => delete rest[field]);
      return rest;
    });
  };

  const setGuardians = (update) =>
    setStudent((current) => ({ ...current, guardians: update(current.guardians) }));

  const changeGuardian = (key, changes) => {
    setGuardians((guardians) =>
      guardians.map((guardian) =>
        guardian.key === key ? { ...guardian, ...changes } : guardian,
      ),
    );
    setErrors((current) => {
      const own = { ...current.guardians?.[key] };
      Object.keys(changes).forEach((field) => delete own[field]);
      return {
        ...current,
        form: undefined,
        guardians: { ...current.guardians, [key]: own },
      };
    });
  };

  const addGuardian = () => {
    const key = nextKey.current++;
    setGuardians((guardians) => [...guardians, { ...EMPTY_GUARDIAN, key }]);
  };

  const removeGuardian = (key) =>
    setGuardians((guardians) => guardians.filter((guardian) => guardian.key !== key));

  const fail = (found) => {
    setErrors(found);
    setTries((current) => current + 1);
  };

  // True when it can be sent. If not, the wrong fields turn red.
  const check = () => {
    const wrong = findWrong(student);
    if (birthDate(student.birth) === null) wrong.birth = t("students.realDate");
    if (!missing.count && !Object.keys(wrong).length) {
      setErrors({});
      return true;
    }
    fail(wrong);
    return false;
  };

  // Puts the cursor on the first thing to correct
  useEffect(() => {
    if (tries === 0) return;
    const field = formRef.current.querySelector(
      '[aria-invalid="true"], .is-bad .ui-segments button',
    );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [tries]);

  return {
    student,
    errors,
    tries,
    missing,
    formRef,
    errorOf,
    guardianErrorOf,
    change,
    changeGuardian,
    addGuardian,
    removeGuardian,
    check,
    fail,
  };
}

export default useStudentForm;
