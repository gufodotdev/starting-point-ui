import ForgotPassword from "./forgot-password";

export const styles = ["simple"];
export const title = "Forgot password";

export default function ForgotPasswordError() {
  return (
    <ForgotPassword
      email="emily.carter@example"
      error="Enter a valid email address"
    />
  );
}
