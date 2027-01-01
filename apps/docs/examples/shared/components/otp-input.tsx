import { FieldError } from "./field-error";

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
      <label className="input-otp input-otp-separated text-base [--input-otp-gap:--spacing(3)] [--input-otp-size:min(--spacing(11.75),(100vw-6.75rem)/6)]">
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
          aria-describedby={error && "code-error"}
        />
      </label>
      <FieldError id="code" error={error} />
    </>
  );
}
