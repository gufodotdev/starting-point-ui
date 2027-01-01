import { Alert } from "@/examples/shared/components/alert";
import ForgotPassword from "./forgot-password";

export const styles = ["simple"];
export const title = "Forgot password";

export default function ForgotPasswordSent() {
  return (
    <ForgotPassword
      alert={<Alert>Check your email for a reset link</Alert>}
      email="emily.carter@example.com"
    />
  );
}
