import EmailVerification from "./email-verification";

export const styles = ["simple"];
export const title = "Verify email";

export default function EmailVerificationError() {
  return <EmailVerification code="381927" error="Invalid or expired code" />;
}
