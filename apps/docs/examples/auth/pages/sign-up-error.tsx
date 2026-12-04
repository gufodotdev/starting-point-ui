import SignUp from "./sign-up";

export const styles = ["simple"];
export const title = "Sign up";

export default function SignUpError() {
  return (
    <SignUp
      values={{ name: "Emily Carter", email: "emily.carter@example.com" }}
      errors={{
        email: "This email is already in use",
        password: "Must be at least 8 characters",
      }}
      focus="email"
    />
  );
}
