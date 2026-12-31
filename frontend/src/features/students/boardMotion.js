// How the cards on the "Enroll students" board travel from one column to another.
// A column hides what sticks out of it, so copies fly over the page while the
// real cards wait, unseen, in their new place.

const TIME = 300; // ms
const STAGGER = 18; // ms between one card and the next
const MOST = 14; // more cards than this at once is only noise
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const cardsIn = (board) => [...board.querySelectorAll("[data-card]")];

// The part of the board or a column that you can see a card in
const isSeen = (box, card) => {
  const column = card.closest(".eb-cards").getBoundingClientRect();
  return box.bottom > column.top && box.top < column.bottom;
};

// Where every visible card is now, by student
export const readCards = (board) =>
  new Map(
    cardsIn(board)
      .map((card) => [card.dataset.card, card.getBoundingClientRect(), card])
      .filter(([, box, card]) => isSeen(box, card))
      .map(([id, box]) => [id, box]),
  );

const fly = (card, from, to, order, tilt) => {
  const copy = card.cloneNode(true);
  copy.removeAttribute("data-card");
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.className = "eb-card is-flying";
  Object.assign(copy.style, {
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    zIndex: 60 - order,
  });
  document.body.append(copy);

  const timing = { duration: TIME, delay: order * STAGGER, easing: EASE, fill: "both" };
  const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) rotate(${tilt}deg)`;
  const flight = copy.animate(
    [{ transform: start }, { transform: "translate(0, 0) rotate(0deg)" }],
    timing,
  );
  const wait = card.animate([{ opacity: 0 }, { opacity: 0 }], { ...timing, fill: "backwards" });
  const land = () => {
    copy.remove();
    wait.cancel();
  };
  flight.finished.then(land, land);
};

// Call it after the cards have their new places. before: readCards from just before.
// moved: the ids of the cards that changed column. ghost: the box that was being
// dragged, when they were dropped.
export function settleCards(board, before, moved, ghost) {
  const movedIds = new Set(moved.map(String));
  const cards = cardsIn(board);
  const first = cards.find((card) => movedIds.has(card.dataset.card));

  // So that you can see where it went, when the column is longer than the screen
  if (first) {
    const list = first.closest(".eb-cards");
    const top = first.offsetTop;
    if (top < list.scrollTop || top + first.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - 60;
    }
  }

  let order = 0;
  // Every place is read before anything starts to move, or the browser would have
  // to work out the page again for each card
  const places = cards.map((card) => [card, card.getBoundingClientRect()]);
  places.forEach(([card, to]) => {
    const id = card.dataset.card;
    const isMoved = movedIds.has(id);
    const from = (isMoved && ghost) || before.get(id);
    if (!isSeen(to, card)) return;

    if (isCalm()) {
      if (isMoved) card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    } else if (isMoved && from && order < MOST) {
      fly(card, from, to, order, ghost ? 2 : 0);
      order += 1;
    } else if (isMoved) {
      card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 160, fill: "backwards" });
    } else if (from && from.top !== to.top) {
      // The others close the gap, or make room
      card.animate(
        [{ transform: `translateY(${from.top - to.top}px)` }, { transform: "none" }],
        { duration: 240, easing: EASE },
      );
    }
  });
}
