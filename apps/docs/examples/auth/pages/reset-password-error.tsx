import ResetPassword from "./reset-password";

export const styles = ["simple"];
export const title = "Reset password";

export default function ResetPasswordError() {
  return (
    <ResetPassword
      errors={{ passwordConfirmation: "The passwords don't match" }}
    />
  );
}
