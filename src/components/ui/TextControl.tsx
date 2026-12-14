import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

import { SiteLink } from "@/components/shell/SiteLink";

type LinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
};

export function TextLink({ href, children, className = "" }: LinkProps) {
  return (
    <SiteLink className={`sc-text ${className}`.trim()} href={href}>
      {children}
    </SiteLink>
  );
}

export function TextButton({ className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`sc-text ${className}`.trim()}>
      {children}
    </button>
  );
}

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
  tone?: "ok" | "bad";
  describedBy?: string;
} & InputHTMLAttributes<HTMLInputElement>;

export function TextField({ label, error, hint, tone, describedBy, id, ...rest }: FieldProps) {
  const fieldId = id ?? label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const described = [hint ? hintId : "", error ? errorId : "", describedBy ?? ""].filter(Boolean).join(" ");
  return (
    <div className="sc-field" data-invalid={error || tone === "bad" ? "true" : "false"} data-tone={tone}>
      <label className="sc-field-label" htmlFor={fieldId}>
        {label}
      </label>
      <input {...rest} id={fieldId} aria-invalid={error || tone === "bad" ? true : undefined} aria-describedby={described || undefined} />
      {hint ? (
        <p id={hintId} className="sc-field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="sc-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
