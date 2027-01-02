import type { ReactNode } from "react";
import { TextField } from "@/examples/shared/components/text-field";
import { AuthFooter } from "../components/auth-footer";
import { AuthHeader } from "../components/auth-header";
import { PageLink } from "../components/page-link";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Forgot password";

export default function ForgotPassword({
  alert,
  email,
  error,
}: {
  alert?: ReactNode;
  email?: string;
  error?: string;
}) {
  return (
    <AuthPage>
      <AuthHeader>Forgot your password?</AuthHeader>
      {alert}
      <form className="field-group" action="/forgot-password" method="post">
        <TextField
          id="email"
          label="Email address"
          type="email"
          placeholder="email@example.com"
          autoComplete="email"
          autoFocus={!alert}
          value={email}
          error={error}
        />
        <button type="submit" className="btn">
          Send reset instructions
        </button>
      </form>
      <AuthFooter>
        Remembered it? <PageLink page="login">Sign in</PageLink>
      </AuthFooter>
    </AuthPage>
  );
}
