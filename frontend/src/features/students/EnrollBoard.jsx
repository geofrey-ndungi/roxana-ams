import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import { plural } from "../../utils/format";
import { enrollmentYear } from "../../utils/years";
import EnrollHeader, { EnrollBreadcrumbs } from "./EnrollHeader";
import { readCards, settleCards } from "./boardMotion";
import { LEAVING, boardColumns, byName, loadLists, placeStudents } from "./enrollment";
import useCardDrag from "./useCardDrag";
import "./EnrollStudents.css";
import "./EnrollBoard.css";

const NEW = "new"; // instead of a class, for students who never had one

// Moves that aren't saved yet: { student id: place }. Kept here so that they are
// still there after a look at another page.
let kept = { yearId: null, moves: {} };

const groupOf = (student) => String(student.lastClass?.id ?? NEW);

function Card({ student, isPicked, isLifted, onPick }) {
  return (
    <button
      type="button"
      className={`eb-card ${isPicked ? "is-picked" : ""} ${isLifted ? "is-lifted" : ""}`}
      data-card={student.id}
      aria-pressed={isPicked}
      onClick={() => onPick(student.id)}
    >
      <Avatar name={student.name} photo={student.photo} />
      <span className="eb-name">
        <span>{student.name}</span>
        <small>{student.admission_number || "–"}</small>
      </span>
    </button>
  );
}

// The board for one year. people: every student with their saved place.
function Board({ people, classes, years, year, onSaved }) {
  const boardRef = useRef(null);
  const [moves, setMoves] = useState(() => (kept.yearId === year.id ? kept.moves : {}));
  const [picked, setPicked] = useState([]);
  const [question, setQuestion] = useState(null); // { title, text } before saving
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [spoken, setSpoken] = useState(""); // for screen readers

  const placeOf = (student) =>
    student.id in moves ? moves[student.id] : student.place;
  const changed = people.filter((student) => placeOf(student) !== student.place);
  const hasChanges = changed.length > 0;

  const groups = useMemo(() => {
    const found = new Map(people.map((student) => [groupOf(student), student.lastClass]));
    return [...found]
      .map(([id, schoolClass]) => ({ id, schoolClass }))
      .sort((a, b) =>
        a.schoolClass && b.schoolClass
          ? byName(a.schoolClass, b.schoolClass)
          : Boolean(b.schoolClass) - Boolean(a.schoolClass),
      );
  }, [people]);
  const leftIn = (groupId) =>
    people.filter((student) => groupOf(student) === groupId && placeOf(student) === null)
      .length;
  // Starts at the first class that still has someone to place
  const [groupId, setGroupId] = useState(
    () => (groups.find(({ id }) => leftIn(id) > 0) || groups[0])?.id,
  );
  const group = groups.find(({ id }) => id === groupId) || groups[0];
  const members = people.filter((student) => groupOf(student) === group?.id);

  const lastYear = Math.max(
    ...years.filter((other) => other.year < year.year).map((other) => other.year),
  );
  const { columns, goal } = boardColumns(
    group?.schoolClass,
    classes,
    new Set(members.flatMap((student) => [student.place, placeOf(student)])),
    Number.isFinite(lastYear) ? lastYear : null,
  );
  const columnName = (place) =>
    place === null ? "No class" : columns.find((column) => column.place === place)?.name;

  useEffect(() => {
    kept = { yearId: year.id, moves };
  }, [year.id, moves]);

  // The browser asks before it throws the moves away
  useEffect(() => {
    if (!hasChanges) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  useEffect(() => {
    if (!picked.length) return undefined;
    const clear = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) setPicked([]);
    };
    window.addEventListener("keydown", clear);
    return () => window.removeEventListener("keydown", clear);
  }, [picked.length]);

  // Puts students in a column, and lets their cards travel there
  const put = (ids, place, { ghost, takeFocus = false } = {}) => {
    const board = boardRef.current;
    const before = readCards(board);
    flushSync(() => {
      setMoves((current) => ({
        ...current,
        ...Object.fromEntries(ids.map((id) => [id, place])),
      }));
      setPicked([]);
      setError("");
      setSpoken(`${plural(ids.length, "student")} moved to ${columnName(place)}`);
    });
    settleCards(board, before, ids, ghost);
    // The button that was pressed is gone now
    if (takeFocus) {
      board.querySelector(`[data-card="${ids[0]}"]`)?.focus({ preventScroll: true });
    }
  };

  const drag = useCardDrag({
    boardRef,
    // Dragging one of the picked cards takes all of them
    idsFor: (id) => (picked.includes(id) ? picked : [id]),
    onDrop: (ids, column, ghost) => {
      const target = columns.find(({ place }) => String(place) === column);
      const isNew = (id) =>
        placeOf(people.find((student) => student.id === id)) !== target?.place;
      const going = target ? ids.filter(isNew) : [];
      if (going.length) put(going, target.place, { ghost });
      else settleCards(boardRef.current, new Map(), ids, ghost); // back where it was
    },
  });

  const pick = (id) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/enrollments/arrange/", {
        academic_year: year.id,
        moves: changed.map((student) => ({
          student: student.id,
          from: student.place,
          to: placeOf(student),
        })),
      });
      setToast(`Saved for ${plural(data.saved, "student")}`);
      await onSaved(true);
      setMoves({});
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Couldn’t confirm that it was saved. Check the board before you try again.",
      );
      // Someone else may have changed the classes meanwhile
      await onSaved(false);
    }
    setBusy(false);
    setQuestion(null);
  };

  // "Grade 6: 24, Leaving: 2"
  const summary = () => {
    const names = new Map([...classes].sort(byName).map(({ id, name }) => [id, name]));
    names.set(LEAVING, "Leaving").set(null, "No class");
    const counts = new Map();
    changed.forEach((student) => {
      const place = placeOf(student);
      const name =
        place !== null && place === student.lastClass?.id
          ? `${names.get(place)} again`
          : names.get(place);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    const order = [...names.values()].flatMap((name) => [name, `${name} again`]);
    return order
      .filter((name) => counts.has(name))
      .map((name) => `${name}: ${counts.get(name)}`)
      .join(", ");
  };

  const lifted = new Set(drag.ids);
  const pickedPlaces = new Set(
    members.filter(({ id }) => picked.includes(id)).map((student) => placeOf(student)),
  );
  const isGoing = (place) => !(pickedPlaces.size === 1 && pickedPlaces.has(place));

  return (
    <>
      <EnrollHeader
        view="/students/enroll"
        year={year}
        waiting={people.filter((student) => student.place === null).length}
      >
        <CustomDropdown
          fits
          className="eb-from"
          label="Last class"
          value={group.id}
          options={groups.map(({ id, schoolClass }) => {
            const left = leftIn(id);
            return {
              value: id,
              label: `${schoolClass?.name || "New students"}, ${left ? `${left} left` : "done"}`,
            };
          })}
          onChange={(value) => {
            setGroupId(value);
            setPicked([]);
          }}
        />
        <button
          type="button"
          className="ui-button is-primary eb-save"
          disabled={!hasChanges}
          onClick={() => {
            setPicked([]);
            setQuestion({
              title: `Save for ${plural(changed.length, "student")}?`,
              text: summary(),
            });
          }}
        >
          {hasChanges ? `Save ${changed.length}` : "Save"}
        </button>
      </EnrollHeader>

      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}

      <div className="eb-stage">
        <div
          className={`eb-board ${picked.length ? "has-picked" : ""}`}
          ref={boardRef}
          style={{ "--columns": columns.length }}
        >
          {columns.map(({ place, name }) => {
            const cards = members.filter((student) => placeOf(student) === place);
            return (
              <section
                key={String(place)}
                className={`eb-column ${drag.over === String(place) ? "is-over" : ""}`}
                data-column={String(place)}
                aria-label={name}
              >
                <header>
                  <h2>{name}</h2>
                  <span>{cards.length}</span>
                </header>
                {place === null && goal && cards.length > 0 && (
                  <button
                    type="button"
                    className="ui-button is-primary eb-all"
                    onClick={(event) =>
                      put(
                        cards.map(({ id }) => id),
                        goal.place,
                        { takeFocus: event.detail === 0 },
                      )
                    }
                  >
                    Move all to {goal.name}
                  </button>
                )}
                <div className="eb-cards">
                  {cards.map((student) => (
                    <Card
                      key={student.id}
                      student={student}
                      isPicked={picked.includes(student.id)}
                      isLifted={lifted.has(student.id)}
                      onPick={pick}
                    />
                  ))}
                  {cards.length === 0 && (
                    <p>{place === null ? "All done" : "Drag students here"}</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {picked.length > 0 && !drag.ids.length && (
          <div className="eb-float" role="group" aria-label="Move the selected students">
            <strong>{picked.length} selected</strong>
            {columns
              .filter(({ place }) => isGoing(place))
              .map(({ place, name }) => (
                <button
                  key={String(place)}
                  type="button"
                  className="ui-button"
                  onClick={(event) =>
                    put(picked, place, { takeFocus: event.detail === 0 })
                  }
                >
                  {place === null ? "No class" : name}
                </button>
              ))}
          </div>
        )}
      </div>

      <p className="ui-hidden" role="status">
        {spoken}
      </p>
      <div role="status">
        {toast && (
          <p className="eb-toast" onAnimationEnd={() => setToast("")}>
            {toast}
          </p>
        )}
      </div>

      {question && (
        <AlertDialog
          {...question}
          left={{ label: "Cancel", onClick: () => setQuestion(null) }}
          right={{ label: busy ? "Saving" : "Save", onClick: save }}
          busy={busy}
          onClose={() => setQuestion(null)}
        />
      )}
    </>
  );
}

function EnrollBoard() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [lists, setLists] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    loadLists()
      .then((loaded) => {
        if (active) setLists(loaded);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const year = lists && enrollmentYear(lists.years);
  const people = useMemo(
    () => (lists && year ? placeStudents(lists, year.id) : []),
    [lists, year],
  );

  if (!isAdmin) return <Navigate to="/" replace />;

  const reload = async (wasSaved) => {
    try {
      setLists(await loadLists());
    } catch {
      // Without new lists, the old ones would show the saved students as waiting
      if (wasSaved) {
        kept = { yearId: null, moves: {} };
        setLists(null);
        setFailed(true);
      }
    }
  };

  let content = <PageSkeleton label="Loading students" cards={[[520, 520, 520, 520]]} />;
  if (failed) {
    content = (
      <div className="ui-message" role="alert">
        <h2>Students didn’t load</h2>
        <button
          type="button"
          className="ui-button"
          onClick={() => {
            setFailed(false);
            setRetryKey((current) => current + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  } else if (lists && (!year || !lists.classes.length || !people.length)) {
    const missing = !year ? "academic year" : lists.classes.length ? "students" : "classes";
    content = (
      <div className="ui-message">
        <h2>No {missing} yet</h2>
      </div>
    );
  } else if (lists) {
    content = (
      <Board
        people={people}
        classes={lists.classes}
        years={lists.years}
        year={year}
        onSaved={reload}
      />
    );
  }

  return (
    <div className={`ui-page eb-page ${lists ? "ui-enter" : ""}`}>
      <EnrollBreadcrumbs />
      {content}
    </div>
  );
}

export default EnrollBoard;
