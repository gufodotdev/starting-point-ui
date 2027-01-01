import { OtpInput } from "@/examples/shared/components/otp-input";
import { AuthHeader } from "../components/auth-header";
import { SignOutForm } from "../components/sign-out-form";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Verify email";

export default function EmailVerification({
  code,
  error,
}: {
  code?: string;
  error?: string;
}) {
  return (
    <AuthPage>
      <AuthHeader>Verify your email</AuthHeader>
      <div className="grid gap-3">
        <form className="field-group" action="/email/verify" method="post">
          <div className="field">
            <label className="text-sm text-muted-foreground" htmlFor="code">
              Enter the code sent to{" "}
              <span className="block font-semibold text-foreground">
                emily.carter@example.com
              </span>
            </label>
            <OtpInput autoFocus value={code} error={error} />
          </div>
          <button type="submit" className="btn">
            Verify email
          </button>
        </form>
        <form
          className="grid"
          action="/email/verification-notification"
          method="post"
        >
          <button type="submit" className="btn btn-outline">
            Resend code
          </button>
        </form>
      </div>
      <SignOutForm>Wrong email?</SignOutForm>
    </AuthPage>
  );
}
