type Props = {
  id?: string;
  label: string;
  hint?: string;
  length: number;
  value: string;
  onChange: (value: string) => void;
};

export function CodeField({ id = "approval-code", label, hint, length, value, onChange }: Props) {
  const hintId = `${id}-hint`;
  return (
    <div className="sc-field">
      <label className="sc-field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        value={value}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, length))}
      />
      {hint ? (
        <p id={hintId} className="sc-field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
