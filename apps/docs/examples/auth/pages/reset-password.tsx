import { PasswordField } from "@/examples/shared/components/password-field";
import { Script } from "@/examples/shared/components/script";
import { AuthFooter } from "../components/auth-footer";
import { AuthHeader } from "../components/auth-header";
import { PageLink } from "../components/page-link";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Reset password";

export default function ResetPassword({
  errors = {},
}: {
  errors?: { password?: string; passwordConfirmation?: string };
}) {
  return (
    <AuthPage>
      <AuthHeader>Reset your password</AuthHeader>
      <form className="field-group" action="/reset-password" method="post">
        <input type="hidden" name="token" defaultValue="" />
        <input
          type="email"
          name="email"
          defaultValue="emily.carter@example.com"
          autoComplete="username"
          hidden
        />
        <PasswordField
          id="password"
          label="New password"
          placeholder="Create a new password"
          autoComplete="new-password"
          error={errors.password}
        />
        <PasswordField
          id="password-confirmation"
          name="password_confirmation"
          label="Confirm new password"
          placeholder="Enter your new password again"
          autoComplete="new-password"
          error={errors.passwordConfirmation}
        />
        <button type="submit" className="btn">
          Reset password
        </button>
        <Script src="shared/scripts/password-toggle.js" />
      </form>
      <AuthFooter>
        Remembered it? <PageLink page="login">Sign in</PageLink>
      </AuthFooter>
    </AuthPage>
  );
}
