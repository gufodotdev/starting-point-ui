import TwoFactor from "./two-factor";

export const styles = ["simple"];
export const title = "Two-factor authentication";

export default function TwoFactorError() {
  return <TwoFactor code="381927" error="Invalid code" />;
}
