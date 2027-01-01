import { PasswordField } from "@/examples/shared/components/password-field";
import { Script } from "@/examples/shared/components/script";
import { TextField } from "@/examples/shared/components/text-field";
import { AuthFooter } from "../components/auth-footer";
import { AuthHeader } from "../components/auth-header";
import { LegalNote } from "../components/legal-note";
import { PageLink } from "../components/page-link";
import { Separator } from "../components/separator";
import { SocialButtons } from "../components/social-buttons";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Sign up";

export default function SignUp({
  values = {},
  errors = {},
  focus = "name",
}: {
  values?: { name?: string; email?: string };
  errors?: { name?: string; email?: string; password?: string };
  focus?: "name" | "email" | "password";
}) {
  return (
    <AuthPage
      footer={
        <LegalNote>
          By creating an account, you agree to the{" "}
          <a href="#">Terms&nbsp;of&nbsp;Service</a> and{" "}
          <a href="#">Privacy&nbsp;Policy</a>.
        </LegalNote>
      }
    >
      <AuthHeader>Sign up to Keystone</AuthHeader>
      <form className="field-group" action="/register" method="post">
        <TextField
          id="name"
          label="Name"
          placeholder="Full name"
          autoComplete="name"
          autoFocus={focus === "name"}
          value={values.name}
          error={errors.name}
        />
        <TextField
          id="email"
          label="Email address"
          type="email"
          placeholder="email@example.com"
          autoComplete="email"
          autoFocus={focus === "email"}
          value={values.email}
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Password"
          placeholder="Create a password"
          autoComplete="new-password"
          autoFocus={focus === "password"}
          description="Must be at least 8 characters long."
          error={errors.password}
        />
        <button type="submit" className="btn">
          Create account
        </button>
        <Script src="shared/scripts/password-toggle.js" />
      </form>
      <Separator>Or</Separator>
      <SocialButtons />
      <AuthFooter>
        Already have an account? <PageLink page="login">Sign in</PageLink>
      </AuthFooter>
    </AuthPage>
  );
}
