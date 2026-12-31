import { useEffect, useRef, useState } from "react";

const START = 6; // px a mouse moves before it counts as dragging
const HOLD = 220; // ms a finger rests on a card to pick it up, so a swipe still scrolls
const SLIP = 8; // px that finger may move meanwhile
const EDGE = 56; // px from the side of the board where it starts to scroll

const NOTHING = { ids: [], over: undefined };

const columnAt = (x, y) =>
  document.elementFromPoint(x, y)?.closest("[data-column]")?.dataset.column;

// What follows the pointer: a copy of the card, with a number when there are more
const makeGhost = (card, count) => {
  const box = card.getBoundingClientRect();
  const ghost = document.createElement("div");
  ghost.className = `eb-ghost ${count > 1 ? "is-pile" : ""}`;
  ghost.style.width = `${box.width}px`;
  const copy = card.cloneNode(true);
  copy.removeAttribute("data-card");
  copy.className = "eb-card";
  ghost.append(copy);
  if (count > 1) {
    const badge = document.createElement("b");
    badge.textContent = count;
    ghost.append(badge);
  }
  ghost.inert = true;
  document.body.append(ghost);
  return { ghost, box };
};

// Dragging the cards of a board. Cards have data-card and columns data-column.
// idsFor(id): everything that comes along with that card.
// onDrop(ids, column, box): column is undefined when it was let go outside, or
// cancelled. box is where the dragged card was at that moment.
// Returns the ids being dragged, the column under them, and what goes on the board.
function useCardDrag({ boardRef, idsFor, onDrop }) {
  const [dragging, setDragging] = useState(NOTHING);
  const drag = useRef(null);
  const latest = useRef({});

  useEffect(() => {
    latest.current = { idsFor, onDrop };
  });

  useEffect(() => {
    const board = boardRef.current;

    const setOver = (over) => {
      if (over === drag.current.over) return;
      drag.current.over = over;
      setDragging((current) => ({ ...current, over }));
    };

    // Written straight to the element: a render for every move would lag behind
    const follow = () => {
      const { ghost, x, y, grabX, grabY } = drag.current;
      ghost.style.transform = `translate(${x - grabX}px, ${y - grabY}px)`;
      setOver(columnAt(x, y));
    };

    // On a phone the other columns are off the screen, until you get to the side
    const scrollSideways = () => {
      const current = drag.current;
      if (!current?.ghost) return;
      const box = board.getBoundingClientRect();
      const left = Math.max(box.left, 0) + EDGE - current.x;
      const right = current.x - (Math.min(box.right, window.innerWidth) - EDGE);
      const push = right > 0 ? right : left > 0 ? -left : 0;
      if (push && board.scrollWidth > board.clientWidth) {
        board.scrollLeft += Math.max(-12, Math.min(12, push / 4));
        setOver(columnAt(current.x, current.y));
      }
      current.frame = requestAnimationFrame(scrollSideways);
    };

    const lift = () => {
      const current = drag.current;
      const ids = latest.current.idsFor(current.id);
      const { ghost, box } = makeGhost(current.card, ids.length);
      Object.assign(current, {
        ids,
        ghost,
        grabX: current.startX - box.left,
        grabY: current.startY - box.top,
      });
      document.documentElement.classList.add("is-dragging-card");
      if (current.isTouch) navigator.vibrate?.(10);
      setDragging({ ids, over: undefined });
      follow();
      current.frame = requestAnimationFrame(scrollSideways);
    };

    const stop = () => {
      const current = drag.current;
      if (!current) return null;
      drag.current = null;
      clearTimeout(current.hold);
      cancelAnimationFrame(current.frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape, true);
      document.documentElement.classList.remove("is-dragging-card");
      if (!current.ghost) return null;
      const box = current.ghost.getBoundingClientRect();
      current.ghost.remove();
      setDragging(NOTHING);
      return { ids: current.ids, over: current.over, box };
    };

    const move = (event) => {
      const current = drag.current;
      if (event.pointerId !== current.pointerId) return;
      current.x = event.clientX;
      current.y = event.clientY;
      if (current.ghost) {
        follow();
        return;
      }
      const distance = Math.hypot(current.x - current.startX, current.y - current.startY);
      if (current.isTouch) {
        if (distance > SLIP) stop();
      } else if (distance >= START) lift();
    };

    const release = (event) => {
      if (event.pointerId !== drag.current.pointerId) return;
      const dropped = stop();
      if (!dropped) return;
      // Letting go also clicks the card, which would select it
      const swallow = (click) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      latest.current.onDrop(dropped.ids, dropped.over, dropped.box);
    };

    const cancel = () => {
      const dropped = stop();
      if (dropped) latest.current.onDrop(dropped.ids, undefined, dropped.box);
    };

    const escape = (event) => {
      if (event.key !== "Escape" || !drag.current?.ghost) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };

    const press = (event) => {
      const card = event.target.closest("[data-card]");
      if (!card || event.button !== 0 || drag.current) return;
      const isTouch = event.pointerType === "touch";
      drag.current = {
        id: Number(card.dataset.card),
        card,
        isTouch,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        hold: isTouch ? setTimeout(lift, HOLD) : undefined,
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("blur", cancel);
      window.addEventListener("keydown", escape, true);
    };

    // A held finger drags the card, so it must not scroll or open a menu as well
    const keepStill = (event) => {
      if (drag.current?.ghost) event.preventDefault();
    };
    const noMenu = (event) => {
      if (drag.current?.isTouch) event.preventDefault();
    };
    const noNativeDrag = (event) => event.preventDefault(); // of a photo

    board.addEventListener("pointerdown", press);
    board.addEventListener("touchmove", keepStill, { passive: false });
    board.addEventListener("contextmenu", noMenu);
    board.addEventListener("dragstart", noNativeDrag);
    return () => {
      stop();
      board.removeEventListener("pointerdown", press);
      board.removeEventListener("touchmove", keepStill);
      board.removeEventListener("contextmenu", noMenu);
      board.removeEventListener("dragstart", noNativeDrag);
    };
  }, [boardRef]);

  return dragging;
}

export default useCardDrag;
