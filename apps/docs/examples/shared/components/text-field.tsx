import { FieldError } from "./field-error";

export function TextField({
  id,
  label,
  type = "text",
  placeholder,
  autoComplete,
  autoFocus,
  value,
  error,
}: {
  id: string;
  label: string;
  type?: string;
  placeholder: string;
  autoComplete: string;
  autoFocus?: boolean;
  value?: string;
  error?: string;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        className="input"
        id={id}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        autoFocus={autoFocus}
        name={id}
        defaultValue={value}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error && `${id}-error`}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}
