import { OtpInput } from "../../shared/components/fields";
import {
  AuthHeader,
  linkStyles,
  Separator,
  SignOutForm,
} from "../components/components";
import { AuthPage } from "../layouts/auth";
import { QrCode } from "../components/qr-code";

export { styles } from "../layouts/auth";
export const title = "Set up two-factor authentication";

export default function TwoFactorSetup({
  code,
  error,
}: {
  code?: string;
  error?: string;
}) {
  return (
    <AuthPage>
      <AuthHeader>Set up an authenticator</AuthHeader>
      <div className="grid gap-4">
        <div className="grid gap-2 text-sm">
          <h2 className="font-medium">Scan the QR code</h2>
          <p className={`text-muted-foreground ${linkStyles}`}>
            Use an authenticator app like{" "}
            <a href="https://1password.com">1Password</a>,{" "}
            <a href="https://support.google.com/accounts/answer/1066447">
              Google Authenticator
            </a>
            , <a href="https://authy.com">Authy</a>, or{" "}
            <a href="https://www.microsoft.com/en/security/mobile-authenticator-app">
              Microsoft Authenticator
            </a>{" "}
            to scan the QR code below.
          </p>
        </div>
        <div className="flex items-center gap-6">
          <div className="shrink-0 rounded-lg border bg-white p-4 [&>svg]:size-32">
            <QrCode />
          </div>
          <div className="text-sm">
            <p className="text-muted-foreground">Can't scan the code?</p>
            <button
              type="button"
              id="setup-key-trigger"
              className="font-medium underline-offset-4 hover:underline"
            >
              View the setup key
            </button>
          </div>
        </div>
      </div>
      <dialog className="dialog" data-sp-toggle="#setup-key-trigger">
        <div className="dialog-panel">
          <button
            type="button"
            className="btn btn-ghost btn-xs btn-icon absolute top-3 right-3"
            aria-label="Close"
            data-sp-dismiss=""
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
          <div className="dialog-header">
            <h2 className="dialog-title">Your setup key</h2>
          </div>
          <div className="dialog-content">
            <code className="text-lg tracking-widest">JBSW Y3DP EHPK 3PXP</code>
          </div>
        </div>
      </dialog>
      <Separator>Then</Separator>
      <form
        className="field-group"
        action="/user/confirmed-two-factor-authentication"
        method="post"
      >
        <div className="field">
          <label className="label" htmlFor="code">
            Enter the code from your app
          </label>
          <OtpInput value={code} error={error} />
        </div>
        <button type="submit" className="btn">
          Enable two-factor
        </button>
      </form>
      <SignOutForm>Wrong account?</SignOutForm>
    </AuthPage>
  );
}
