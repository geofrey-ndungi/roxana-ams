// The bounce at the end of scrolling, like on a Mac or an iPhone: the content
// stretches a little past its end, then springs back.
// Macs, iPhones and Android phones already do this by themselves, so this only
// adds it for a mouse wheel or a touchpad on other computers.

const STRETCH = 0.5; // how easily the content stretches. Lower is stiffer.
const MAX_PULL = 150; // px, so a very fast scroll doesn't stretch too far
const SPRING = 15; // how fast it springs back. Higher is faster.
const PULL_FADES = 0.11; // seconds for a pull to die out after the last scroll
const NEW_SCROLL = 200; // ms without scrolling before it counts as a new scroll
const GIVE_UP = 600; // ms to wait for the page to reach its end
const NEAR_END = 12; // px from the end where the stretch may begin

// The further past the end, the harder it gets to pull.
const rubberBand = (pull, height) =>
  (pull * height * STRETCH) / (height + STRETCH * Math.abs(pull));

const lastScrollTop = (box) => box.scrollHeight - box.clientHeight;

const canScroll = (box, delta) =>
  delta > 0 ? box.scrollTop < lastScrollTop(box) - 1 : box.scrollTop > 1;

// The list, window or page that this scroll moves, or null for none. When all of them
// are at their end, it is the one that bounces: the page, or else the innermost list.
function findScroller(target, delta) {
  const page = document.scrollingElement;
  let box = target instanceof Element ? target : null;
  let atEnd = null;
  for (; box && box !== page && box !== document.body; box = box.parentElement) {
    if (lastScrollTop(box) > 1) {
      const style = getComputedStyle(box);
      const scrolls = style.overflowY === "auto" || style.overflowY === "scroll";
      const keepsScroll = style.overscrollBehaviorY !== "auto";
      const isSidebar = box.matches(".sidebar-nav");
      if (scrolls && (keepsScroll || canScroll(box, delta))) {
        // The sidebar scrolls when it has to, but it never bounces.
        return isSidebar ? null : box;
      }
      if (scrolls && !isSidebar) atEnd ??= box;
    }
    // The page behind an open window stays still.
    if (box.matches("dialog, [popover]")) return null;
  }
  return lastScrollTop(page) > 1 ? page : atEnd;
}

// What moves. On the page the sidebar and the top bar stay still, and in a list or a window
// only the content moves, not its frame.
function findContent(scroller) {
  if (scroller === document.scrollingElement) {
    return [...document.querySelectorAll(".app-main > :not(.workspace-bar)")];
  }
  return [...scroller.children];
}

function wheelPixels(event, scroller) {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    return event.deltaY * scroller.clientHeight;
  }
  return event.deltaY;
}

export function startScrollBounce() {
  const system = navigator.platform;
  if (/Mac|iPhone|iPad/.test(system)) return () => {};
  const isWindows = system.startsWith("Win");
  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let scroller = null;
  let content = [];
  let aim = 0; // where the scroll would end if there were no end
  let pull = 0; // how far past the end that is. Above 0 is past the bottom.
  let offset = 0; // how far the content has moved on the screen
  let speed = 0;
  let lastWheel = 0;
  let lastFrame = 0;
  let frame = 0;

  const rest = () => {
    cancelAnimationFrame(frame);
    for (const item of content) {
      item.style.translate = "";
      item.style.overflow = "";
    }
    scroller = null;
    content = [];
    pull = offset = speed = frame = 0;
  };

  const move = (now) => {
    const seconds = Math.min((now - lastFrame) / 1000, 0.032);
    lastFrame = now;

    const left =
      pull > 0 ? lastScrollTop(scroller) - scroller.scrollTop : scroller.scrollTop;
    const waiting = pull !== 0 && offset === 0 && left > NEAR_END;
    if (waiting) {
      if (now - lastWheel > GIVE_UP) rest();
      else frame = requestAnimationFrame(move);
      return;
    }

    pull *= Math.exp(-seconds / PULL_FADES);
    if (Math.abs(pull) < 0.5) pull = 0;

    // A spring that settles without wobbling.
    const goal = -rubberBand(pull, scroller.clientHeight);
    const gap = offset - goal;
    const push = speed + SPRING * gap;
    const fade = Math.exp(-SPRING * seconds);
    offset = goal + (gap + push * seconds) * fade;
    speed = (speed - SPRING * push * seconds) * fade;

    if (pull === 0 && Math.abs(offset) < 0.3 && Math.abs(speed) < 8) {
      rest();
      return;
    }
    for (const item of content) item.style.translate = `0 ${offset.toFixed(2)}px`;
    frame = requestAnimationFrame(move);
  };

  const handleWheel = (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.shiftKey) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    if (lessMotion.matches) return;
    // Windows already bounces for a touchpad. A mouse wheel moves in steps of 120.
    if (isWindows && event.wheelDeltaY % 120 !== 0) return;

    // A message at the bottom of the window would move along with the content
    if (document.querySelector(".toast")) return;

    const found = findScroller(event.target, event.deltaY);
    if (!found) return;
    if (found !== scroller) {
      rest();
      scroller = found;
      content = findContent(found);
      lastWheel = 0;
    }

    const now = performance.now();
    const delta = wheelPixels(event, scroller);
    const turnedBack = pull * delta < 0;
    if (turnedBack) pull = 0;
    if (turnedBack || now - lastWheel > NEW_SCROLL) aim = scroller.scrollTop;
    lastWheel = now;

    aim += delta;
    const end = Math.min(Math.max(aim, 0), lastScrollTop(scroller));
    pull = Math.max(-MAX_PULL, Math.min(MAX_PULL, pull + aim - end));
    aim = end;

    if (!frame && pull !== 0) {
      lastFrame = now;
      // A box that moves also holds its closed dropdown menus, and they would
      // make the page longer while it bounces.
      for (const item of content) {
        if (item.querySelector(".custom-dropdown-menu")) item.style.overflow = "clip";
      }
      frame = requestAnimationFrame(move);
    }
  };

  window.addEventListener("wheel", handleWheel, { passive: true });
  return () => {
    window.removeEventListener("wheel", handleWheel);
    rest();
  };
}
