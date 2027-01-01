import type { ReactNode } from "react";
import { PasswordField } from "@/examples/shared/components/password-field";
import { Script } from "@/examples/shared/components/script";
import { TextField } from "@/examples/shared/components/text-field";
import { AuthFooter } from "../components/auth-footer";
import { AuthHeader } from "../components/auth-header";
import { PageLink } from "../components/page-link";
import { Separator } from "../components/separator";
import { SocialButtons } from "../components/social-buttons";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Sign in";

export default function Login({
  alert,
  email,
  focus = "email",
}: {
  alert?: ReactNode;
  email?: string;
  focus?: "email" | "password";
}) {
  return (
    <AuthPage>
      <AuthHeader>Sign in to Keystone</AuthHeader>
      {alert}
      <form className="field-group" action="/login" method="post">
        <TextField
          id="email"
          label="Email address"
          type="email"
          placeholder="email@example.com"
          autoComplete="email"
          autoFocus={focus === "email"}
          value={email}
        />
        <PasswordField
          id="password"
          label="Password"
          placeholder="Your password"
          autoComplete="current-password"
          autoFocus={focus === "password"}
          action={
            <PageLink
              page="forgot-password"
              className="ms-auto text-sm font-medium underline-offset-4 hover:underline"
            >
              Forgot your password?
            </PageLink>
          }
        />
        <button type="submit" className="btn">
          Sign in
        </button>
        <Script src="shared/scripts/password-toggle.js" />
      </form>
      <Separator>Or</Separator>
      <SocialButtons />
      <AuthFooter>
        Don't have an account? <PageLink page="sign-up">Sign up</PageLink>
      </AuthFooter>
    </AuthPage>
  );
}
