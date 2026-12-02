import { TextField } from "../../shared/components/fields";
import { AuthFooter, AuthHeader, PageLink } from "../components/components";
import { AuthPage } from "../layouts/auth";

export { styles } from "../layouts/auth";
export const title = "Forgot password";

export default function ForgotPassword() {
  return (
    <AuthPage>
      <AuthHeader>Forgot your password?</AuthHeader>
      <form className="field-group" action="/forgot-password" method="post">
        <TextField
          id="email"
          label="Email address"
          type="email"
          placeholder="email@example.com"
          autoComplete="email"
          autoFocus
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
