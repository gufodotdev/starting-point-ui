import { OtpInput } from "@/examples/shared/components/otp-input";
import { AuthHeader } from "../components/auth-header";
import { SignOutForm } from "../components/sign-out-form";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Two-factor authentication";

export default function TwoFactor({
  code,
  error,
}: {
  code?: string;
  error?: string;
}) {
  return (
    <AuthPage>
      <AuthHeader>Check your authenticator</AuthHeader>
      <form
        className="field-group"
        action="/two-factor-challenge"
        method="post"
      >
        <div className="field">
          <label className="label" htmlFor="code">
            Enter the code from your app
          </label>
          <OtpInput autoFocus value={code} error={error} />
        </div>
        <button type="submit" className="btn">
          Continue
        </button>
      </form>
      <SignOutForm>Wrong account?</SignOutForm>
    </AuthPage>
  );
}
