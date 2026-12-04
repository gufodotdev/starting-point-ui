import TwoFactorSetup from "./two-factor-setup";

export const styles = ["simple"];
export const title = "Set up two-factor authentication";

export default function TwoFactorSetupError() {
  return <TwoFactorSetup code="381927" error="Invalid code" />;
}
