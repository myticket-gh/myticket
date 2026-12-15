"use client";

import { useRef } from "react";

export function CodeBoxes({
  digits,
  bad = false,
  label,
  onChange,
}: {
  digits: string[];
  bad?: boolean;
  label: string;
  onChange?: (next: string[]) => void;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const boxes = digits.length === 6 ? digits : ["", "", "", "", "", ""];

  function write(index: number, value: string) {
    if (!onChange) return;
    const next = [...boxes];
    next[index] = value;
    onChange(next);
  }

  function onPaste(text: string) {
    if (!onChange) return;
    const chars = text.replace(/\D/g, "").slice(0, 6).split("");
    const next = ["", "", "", "", "", ""];
    chars.forEach((char, index) => {
      next[index] = char;
    });
    onChange(next);
    refs.current[Math.min(Math.max(chars.length, 1), 6) - 1]?.focus();
  }

  return (
    <div className={bad ? "as-otp as-bad" : "as-otp"}>
      {boxes.map((digit, index) => (
        <label key={index} className="as-cell">
          <input
            ref={(node) => {
              refs.current[index] = node;
            }}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={`${label} digit ${index + 1}`}
            maxLength={index === 0 ? 6 : 1}
            value={digit}
            readOnly={!onChange}
            onChange={(event) => {
              const raw = event.target.value.replace(/\D/g, "");
              if (raw.length > 1) {
                onPaste(raw);
                return;
              }
              write(index, raw.slice(-1));
              if (raw && index < 5) refs.current[index + 1]?.focus();
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !boxes[index] && index > 0) refs.current[index - 1]?.focus();
            }}
            onPaste={(event) => {
              event.preventDefault();
              onPaste(event.clipboardData.getData("text"));
            }}
          />
        </label>
      ))}
    </div>
  );
}
