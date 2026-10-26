"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { NoticeIcon, type NoticeIconName } from "./NoticeIcon";

type Option = { value: string; label: string; icon?: NoticeIconName; lang?: string };
type Props = { label: string; value: string; options: Option[]; onChange: (value: string) => void; className?: string; icon?: NoticeIconName; display?: ReactNode; disabled?: boolean; lang?: string; align?: "start" | "end" };
const searchable = (value: string) => value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();

export function CustomSelect({ label, value, options, onChange, className = "", icon, display, disabled = false, lang, align = "start" }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<CSSProperties>({});
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selected = options[selectedIndex];

  const placePopup = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const width = Math.min(Math.max(rect.width, 224), viewportWidth - 24);
    const below = viewportTop + viewportHeight - rect.bottom - 12;
    const above = rect.top - viewportTop - 12;
    const upwards = below < Math.min(176, options.length * 44 + 8) && above > below;
    const height = Math.min(352, options.length * 44 + 8, Math.max(44, upwards ? above : below));
    const desiredLeft = align === "end" ? rect.right - width : rect.left;
    setPosition({ width, left: Math.max(viewportLeft + 12, Math.min(desiredLeft, viewportLeft + viewportWidth - width - 12)), top: upwards ? rect.top - height - 4 : rect.bottom + 4, maxHeight: height });
  };

  const show = (index = selectedIndex) => {
    if (disabled || options.length === 0) return;
    placePopup();
    setActiveIndex(index);
    setOpen(true);
  };
  const choose = (index: number) => {
    const next = options[index];
    if (!next) return;
    setOpen(false);
    onChange(next.value);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !popup.current?.contains(event.target)) setOpen(false);
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && popup.current?.contains(event.target)) return;
      setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("scroll", scroll, { capture: true, passive: true });
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, [open]);

  useEffect(() => {
    if (open) popup.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") { if (open) event.preventDefault(); setOpen(false); return; }
    if (event.key === "Tab") {
      if (open && options[activeIndex]?.value !== value) onChange(options[activeIndex].value);
      setOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(activeIndex); else show();
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const current = open ? activeIndex : selectedIndex;
      const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : open ? Math.max(0, Math.min(options.length - 1, current + (event.key === "ArrowDown" ? 1 : -1))) : current;
      if (open) setActiveIndex(next); else show(next);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const text = (now - typed.current.time < 700 ? typed.current.text : "") + searchable(event.key);
      typed.current = { text, time: now };
      const repeated = [...text].every((character) => character === text[0]);
      const query = repeated ? text[0] : text;
      const current = open ? activeIndex : selectedIndex;
      const start = repeated ? current + 1 : current;
      const index = options.map((_, offset) => (start + offset) % options.length).find((index) => searchable(options[index].label).startsWith(query));
      if (index !== undefined) {
        event.preventDefault();
        if (open) setActiveIndex(index); else show(index);
      }
    }
  };

  return <>
    <button ref={trigger} type="button" className={`custom-select-trigger ${className}`} role="combobox" aria-label={`${label} · ${selected?.label ?? ""}`} aria-haspopup="listbox" aria-controls={open ? `${id}-options` : undefined} aria-expanded={open} aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined} disabled={disabled} title={`${label} · ${selected?.label ?? ""}`} lang={lang} onClick={() => open ? setOpen(false) : show()} onKeyDown={onKeyDown}>
      {icon && <NoticeIcon name={icon} />}{display ?? <span className="custom-select-value" lang={selected?.lang}>{selected?.label ?? label}</span>}<span className="select-chevron"><NoticeIcon name="chevron" /></span>
    </button>
    {open && createPortal(<div ref={popup} id={`${id}-options`} className="control-popover" role="listbox" aria-label={label} lang={lang} style={position} onPointerDown={(event) => event.preventDefault()}>
      {options.map((option, index) => <div key={option.value} id={`${id}-option-${index}`} role="option" aria-selected={option.value === value} data-index={index} className={`control-option${activeIndex === index ? " is-highlighted" : ""}`} lang={option.lang} onPointerMove={() => setActiveIndex(index)} onClick={() => choose(index)}>
        {option.icon && <NoticeIcon name={option.icon} />}<span>{option.label}</span><span className="option-check">{option.value === value && <NoticeIcon name="check" />}</span>
      </div>)}
    </div>, document.body)}
  </>;
}
