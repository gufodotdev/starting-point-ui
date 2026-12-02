import {
  PasswordField,
  PasswordToggleScript,
  TextField,
} from "../../shared/components/fields";
import {
  AuthFooter,
  AuthHeader,
  LegalNote,
  PageLink,
  Separator,
  SocialButtons,
} from "../components/components";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Sign up";

export default function SignUp() {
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
          autoFocus
        />
        <TextField
          id="email"
          label="Email address"
          type="email"
          placeholder="email@example.com"
          autoComplete="email"
        />
        <PasswordField
          id="password"
          label="Password"
          placeholder="Create a password"
          autoComplete="new-password"
          description="Must be at least 8 characters long."
        />
        <button type="submit" className="btn">
          Create account
        </button>
        <PasswordToggleScript />
      </form>
      <Separator>Or</Separator>
      <SocialButtons />
      <AuthFooter>
        Already have an account? <PageLink page="login">Sign in</PageLink>
      </AuthFooter>
    </AuthPage>
  );
}
