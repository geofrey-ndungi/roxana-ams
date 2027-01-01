import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import "./MoreMenu.css";

const ITEM_HEIGHT = 44;
const PADDING = 12;
const GAP = 4;

// A "…" button with a few actions. items: [{ label, onSelect, isDanger }]
// The browser closes the menu on Escape or a press outside it.
function MoreMenu({ label, items, disabled = false }) {
  const menuId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);

  // The menu is placed on the window, so it would stay behind when you scroll
  useEffect(() => {
    if (!open) return undefined;
    const close = () => menuRef.current?.hidePopover();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  // Under the button, or above it at the bottom of the window
  const place = (event) => {
    if (event.newState !== "open") return;
    const box = triggerRef.current.getBoundingClientRect();
    const height = items.length * ITEM_HEIGHT + PADDING;
    const opensUp = box.bottom + GAP + height > window.innerHeight;
    const menu = menuRef.current;
    menu.style.right = `${document.documentElement.clientWidth - box.right}px`;
    menu.style.top = `${opensUp ? box.top - GAP - height : box.bottom + GAP}px`;
    menu.style.transformOrigin = opensUp ? "bottom right" : "top right";
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`ui-icon-button ${open ? "is-open" : ""}`}
        aria-label={label}
        disabled={disabled}
        popoverTarget={menuId}
      >
        <Ellipsis size={22} strokeWidth={2.6} aria-hidden="true" />
      </button>
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        className="ui-menu more-menu"
        onBeforeToggle={place}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            className={item.isDanger ? "is-danger" : undefined}
            onClick={() => {
              menuRef.current.hidePopover();
              item.onSelect();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

export default MoreMenu;
