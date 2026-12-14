"use client";

import { useEffect, useRef, useState } from "react";

export type ColorSwatchOption = {
  readonly value: string;
  readonly label: string;
  readonly swatchClass: string;
};

const FIELD_CLASS =
  "border-line bg-surface text-fg focus-visible:ring-ring flex min-h-10 w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none";

export function ColorSwatchSelect({
  id,
  label,
  options,
  value,
  defaultValue,
  name,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly options: readonly ColorSwatchOption[];
  readonly value?: string;
  readonly defaultValue?: string;
  readonly name?: string;
  readonly onChange?: (value: string) => void;
}) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? options[0]?.value ?? "");
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const requestedValue = value ?? uncontrolledValue;
  const selected = options.find((option) => option.value === requestedValue) ?? options[0];
  const selectedValue = selected?.value ?? "";

  useEffect(() => {
    function closeOnOutsideClick(event: PointerEvent): void {
      if (event.target instanceof Node && !detailsRef.current?.contains(event.target)) {
        if (detailsRef.current !== null) detailsRef.current.open = false;
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  function choose(nextValue: string): void {
    if (value === undefined) setUncontrolledValue(nextValue);
    onChange?.(nextValue);
    if (detailsRef.current !== null) detailsRef.current.open = false;
  }

  if (selected === undefined) return null;

  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-label`} className="text-fg-muted text-xs">
        {label}
      </span>
      <details ref={detailsRef} className="group relative">
        <summary
          aria-labelledby={`${id}-label`}
          className={`${FIELD_CLASS} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
        >
          <span className={`${selected.swatchClass} border-line size-4 shrink-0 rounded-full border`} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{selected.label}</span>
          <span className="text-fg-muted text-xs" aria-hidden="true">▾</span>
        </summary>
        <div
          role="group"
          aria-labelledby={`${id}-label`}
          className="border-line bg-surface absolute z-50 mt-1 flex max-h-64 w-full min-w-48 flex-col gap-1 overflow-y-auto rounded-xl border p-1.5 shadow-lg"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={option.value === selectedValue}
              onClick={() => choose(option.value)}
              className="text-fg hover:bg-surface-raised focus-visible:ring-ring flex min-h-10 items-center gap-2 rounded-lg px-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className={`${option.swatchClass} border-line size-4 shrink-0 rounded-full border`} aria-hidden="true" />
              <span className="flex-1">{option.label}</span>
              {option.value === selectedValue ? <span aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      </details>
      {name === undefined ? null : <input type="hidden" name={name} value={selectedValue} />}
    </div>
  );
}
