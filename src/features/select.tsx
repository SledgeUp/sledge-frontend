"use client";
// Themed replacement for native <select>: a button plus a listbox in the top layer (popover), so
// options match the palette in both themes and are never clipped by a scrolling sheet.
// Keyboard: arrows, Home/End, Enter/Space, Escape, type-ahead. Works controlled (value/onChange)
// or uncontrolled in a form (defaultValue + name, posted through a hidden input).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

export type SelectOption<T extends string | number> = { value: T; label: string };

type Props<T extends string | number> = {
  options: SelectOption<T>[];
  value?: T | null;
  defaultValue?: T;
  onChange?: (value: T) => void;
  name?: string;
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
};

const popoverSupported = () => typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

export function Select<T extends string | number>({ options, value, defaultValue, onChange, name, required, placeholder, ariaLabel, disabled, className }: Props<T>) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [inner, setInner] = useState<T | null>(defaultValue ?? null);
  const current = value === undefined ? inner : value;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [popover, setPopover] = useState(false);
  useEffect(() => setPopover(popoverSupported()), []);
  const selected = options.find((o) => o.value === current);

  const place = useCallback(() => {
    const t = trigger.current, l = list.current;
    if (!t || !l || !popover) return;
    const r = t.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 10, above = r.top - 10;
    const want = Math.min(l.scrollHeight, 300);
    const down = below >= want || below >= above;
    l.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8))}px`;
    l.style.width = `${Math.max(r.width, 180)}px`;
    l.style.maxHeight = `${Math.max(140, Math.min(300, down ? below : above))}px`;
    l.style.top = down ? `${r.bottom + 4}px` : "auto";
    l.style.bottom = down ? "auto" : `${window.innerHeight - r.top + 4}px`;
  }, [popover]);

  useLayoutEffect(() => {
    const l = list.current;
    if (!l) return;
    if (open) {
      if (popover) {
        try { l.showPopover(); } catch { /* already open */ }
        place();
      }
      l.focus({ preventScroll: true });
    } else if (popover) {
      try { l.hidePopover(); } catch { /* already closed */ }
    }
  }, [open, place, popover]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !trigger.current?.contains(t)) setOpen(false);
    };
    const scroll = (e: Event) => {
      if (list.current?.contains(e.target as Node)) return;
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect || rect.bottom <= 0 || rect.top >= window.innerHeight) setOpen(false);
      else place();
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [open, place]);

  useEffect(() => {
    const panel = list.current;
    const option = panel?.querySelector<HTMLElement>(`[data-i="${active}"]`);
    if (!open || !panel || !option) return;
    // Scroll the options without moving the sheet underneath the popover.
    const { top } = panel.getBoundingClientRect();
    const bounds = option.getBoundingClientRect();
    const contentTop = top + panel.clientTop;
    const contentBottom = contentTop + panel.clientHeight;
    if (bounds.top < contentTop) panel.scrollTop += bounds.top - contentTop;
    else if (bounds.bottom > contentBottom) panel.scrollTop += bounds.bottom - contentBottom;
  }, [active, open]);

  const openList = () => {
    if (disabled || !options.length) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus({ preventScroll: true });
  };
  const choose = (i: number) => {
    const o = options[i];
    if (!o) return;
    if (value === undefined) setInner(o.value);
    onChange?.(o.value);
    close();
  };
  const typeAhead = (ch: string) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + ch.toLowerCase(), at: now };
    const start = typed.current.text.length === 1 ? active + 1 : active;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (options[i]?.label.toLowerCase().replace(/^[^a-z0-9]+/, "").startsWith(typed.current.text)) return setActive(i);
    }
  };
  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      openList();
    }
  };
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(last); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
    else if (e.key === "Escape") {
      // Close only the list, never the sheet behind it.
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") close(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) typeAhead(e.key);
  };

  return (
    <span className={"select" + (className ? " " + className : "")}>
      <button
        type="button"
        ref={trigger}
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={(e) => {
          e.preventDefault();
          if (open) close();
          else openList();
        }}
        onKeyDown={onTriggerKey}
      >
        <span className={selected ? "select-value" : "select-value select-placeholder"}>{selected?.label ?? placeholder ?? "Choose…"}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {name && (
        <input
          className="select-form-value"
          name={name}
          value={current ?? ""}
          required={required}
          tabIndex={-1}
          aria-hidden="true"
          onChange={() => undefined}
          onFocus={() => trigger.current?.focus()}
        />
      )}
      <div
        ref={list}
        id={id}
        role="listbox"
        tabIndex={-1}
        aria-label={ariaLabel}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        popover={popover ? "manual" : undefined}
        hidden={!popover && !open}
        className={"select-list" + (open ? " open" : "")}
        onKeyDown={onListKey}
        // Options live inside the field's <label>; stop clicks from re-activating the trigger.
        onClick={(e) => e.preventDefault()}
      >
        {options.map((o, i) => (
          <div
            key={String(o.value)}
            id={`${id}-${i}`}
            data-i={i}
            role="option"
            aria-selected={o.value === current}
            className={"select-option" + (i === active ? " active" : "")}
            onPointerMove={() => setActive(i)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              choose(i);
            }}
          >
            <span>{o.label}</span>
            {o.value === current && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            )}
          </div>
        ))}
      </div>
    </span>
  );
}

export const minuteOptions = (minutes: number[]): SelectOption<number>[] =>
  minutes.map((m) => ({ value: m, label: m < 60 ? `${m} min` : `${m / 60} h` }));
