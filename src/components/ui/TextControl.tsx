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
} & InputHTMLAttributes<HTMLInputElement>;

export function TextField({ label, error, id, ...rest }: FieldProps) {
  const fieldId = id ?? label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const errorId = `${fieldId}-error`;
  return (
    <div className="sc-field" data-invalid={error ? "true" : "false"}>
      <label className="sc-field-label" htmlFor={fieldId}>
        {label}
      </label>
      <input {...rest} id={fieldId} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} />
      {error ? (
        <p id={errorId} className="sc-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
