import { useLayoutEffect, useRef } from "react";

// Lets each table row travel to its new place when `sort` changes, so the eye
// can follow a student. Call `rememberRows` just before changing the sort.
function useMovingRows(sort) {
  const rows = useRef(new Map());
  const previousTops = useRef(null);

  const rowRef = (id) => (node) => {
    if (node) rows.current.set(id, node);
    else rows.current.delete(id);
  };

  const rememberRows = () => {
    // Measured on screen, so a second click mid-move continues from there.
    previousTops.current = new Map(
      [...rows.current]
        .filter(([, row]) => row.offsetParent)
        .map(([id, row]) => [id, row.getBoundingClientRect().top])
    );
  };

  useLayoutEffect(() => {
    const before = previousTops.current;
    previousTops.current = null;
    if (!before) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const moves = [];
    rows.current.forEach((row, id) => {
      row.getAnimations().forEach((animation) => animation.cancel());
      if (row.offsetParent) moves.push([row, before.get(id)]);
    });
    moves
      .map(([row, top]) => [row, top - row.getBoundingClientRect().top])
      .forEach(([row, distance]) => {
        // It wasn't among the rows on show, so it has nowhere to travel from.
        if (Number.isNaN(distance)) {
          row.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 280,
            easing: "ease-out",
          });
          return;
        }
        if (!distance) return;
        row.animate(
          [{ transform: `translateY(${distance}px)` }, { transform: "none" }],
          { duration: 280, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }
        );
      });
  }, [sort]);

  return { rowRef, rememberRows };
}

export default useMovingRows;
