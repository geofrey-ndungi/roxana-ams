import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

function ExamDropdown({
  value,
  options,
  onChange,
  label,
  placeholder = "Select an option",
  disabled = false,
  required = false,
  invalid = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef(null);
  const listboxId = useId();
  const selectedIndex = options.findIndex(
    (option) => String(option.value) === String(value)
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  useEffect(() => () => clearTimeout(typeaheadTimerRef.current), []);

  const openMenu = (index = selectedIndex >= 0 ? selectedIndex : 0) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const selectOption = (option) => {
    if (option.disabled) return;
    onChange(String(option.value));
    typeaheadRef.current = "";
    clearTimeout(typeaheadTimerRef.current);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (disabled || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openMenu();
      else setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      else setActiveIndex((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) selectOption(options[activeIndex]);
      else openMenu();
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (
      event.key.length === 1 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      const character = event.key.toLocaleLowerCase();
      const previous = typeaheadRef.current;
      const query =
        previous && [...previous].every((item) => item === character)
          ? character
          : previous + character;
      typeaheadRef.current = query;
      const matchIndex = options.findIndex((option) =>
        option.label.toLocaleLowerCase().startsWith(query)
      );
      if (matchIndex >= 0) {
        event.preventDefault();
        setActiveIndex(matchIndex);
        setOpen(true);
      }
      clearTimeout(typeaheadTimerRef.current);
      typeaheadTimerRef.current = setTimeout(() => {
        typeaheadRef.current = "";
      }, 700);
    }
  };

  return (
    <div className={`ex-dropdown ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        className={`ex-dropdown-trigger ${open ? "is-open" : ""} ${
          invalid ? "is-invalid" : ""
        }`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open ? `${listboxId}-option-${activeIndex}` : undefined
        }
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        disabled={disabled || options.length === 0}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={!selectedOption ? "is-placeholder" : ""}>
          {selectedOption?.label || placeholder}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="ex-dropdown-menu"
          id={listboxId}
          role="listbox"
          aria-label={`${label} options`}
        >
          {options.map((option, index) => {
            const selected = index === selectedIndex;
            return (
              <button
                type="button"
                role="option"
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
                className={`ex-dropdown-option ${
                  index === activeIndex ? "is-active" : ""
                } ${selected ? "is-selected" : ""}`}
                id={`${listboxId}-option-${index}`}
                key={option.value}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option)}
                disabled={option.disabled}
              >
                <span>{option.label}</span>
                {selected && <Check size={15} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ExamDropdown;
