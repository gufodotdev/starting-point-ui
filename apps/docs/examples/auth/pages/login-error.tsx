import { Alert } from "@/examples/shared/components/alert";
import Login from "./login";

export const styles = ["simple"];
export const title = "Sign in";

export default function LoginError() {
  return (
    <Login
      alert={<Alert variant="destructive">Invalid email or password</Alert>}
      email="emily.carter@example.com"
      focus="password"
    />
  );
}
