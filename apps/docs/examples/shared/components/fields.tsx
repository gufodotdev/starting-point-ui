import type { ReactNode } from "react";

function describedBy(id: string, error?: string, description?: string) {
  if (error) return `${id}-error`;
  if (description) return `${id}-description`;
  return undefined;
}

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
        aria-describedby={describedBy(id, error)}
      />
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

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
          aria-describedby={describedBy(id, error, description)}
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
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="in-aria-pressed:hidden"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="hidden in-aria-pressed:block"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>
          </button>
        </div>
      </div>
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : (
        description && (
          <p className="field-description" id={`${id}-description`}>
            {description}
          </p>
        )
      )}
    </div>
  );
}

const passwordToggle = `
  {
    const form = document.currentScript.closest("form");
    for (const button of form.querySelectorAll("[data-password-toggle]")) {
      button.addEventListener("click", () => {
        const input = button.closest(".input-group").querySelector("input");
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        button.setAttribute("aria-pressed", show);
      });
    }
  }
`;

export function PasswordToggleScript() {
  return <script dangerouslySetInnerHTML={{ __html: passwordToggle }} />;
}

export function OtpInput({
  autoFocus,
  value,
  error,
}: {
  autoFocus?: boolean;
  value?: string;
  error?: string;
}) {
  return (
    <>
      <label className="input-otp input-otp-separated text-base [--input-otp-gap:--spacing(3)] [--input-otp-size:--spacing(11.75)]">
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <span></span>
        <input
          id="code"
          type="text"
          name="code"
          maxLength={6}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          required
          autoFocus={autoFocus}
          defaultValue={value}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? "code-error" : undefined}
        />
      </label>
      {error && (
        <p className="field-error" id="code-error">
          {error}
        </p>
      )}
    </>
  );
}
