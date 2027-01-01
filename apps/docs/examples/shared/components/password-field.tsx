import { Eye, EyeOff } from "lucide-react";
import type { ReactNode } from "react";
import { FieldError } from "./field-error";

export function PasswordField({
  id,
  name = id,
  label,
  placeholder,
  autoComplete,
  autoFocus,
  action,
  description,
  error,
}: {
  id: string;
  name?: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  autoFocus?: boolean;
  action?: ReactNode;
  description?: string;
  error?: string;
}) {
  const describedBy = error
    ? `${id}-error`
    : description && `${id}-description`;
  const labelElement = (
    <label className="label" htmlFor={id}>
      {label}
    </label>
  );

  return (
    <div className="field">
      {action ? (
        <div className="flex items-center">
          {labelElement}
          {action}
        </div>
      ) : (
        labelElement
      )}
      <div className="input-group">
        <input
          className="input"
          id={id}
          type="password"
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-describedby={describedBy}
          aria-invalid={error ? "true" : undefined}
          required
          autoFocus={autoFocus}
          name={name}
        />
        <div className="input-group-addon input-group-addon-end">
          <button
            type="button"
            className="btn btn-ghost btn-xs btn-icon"
            aria-label="Show password"
            aria-pressed="false"
            data-password-toggle=""
          >
            <Eye className="in-aria-pressed:hidden" />
            <EyeOff className="hidden in-aria-pressed:block" />
          </button>
        </div>
      </div>
      <FieldError id={id} error={error} />
      {description && !error && (
        <p className="field-description" id={`${id}-description`}>
          {description}
        </p>
      )}
    </div>
  );
}
