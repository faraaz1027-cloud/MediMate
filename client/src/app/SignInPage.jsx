import { useState } from "react";
import Button from "../shared/Button.jsx";
import Field from "../shared/Field.jsx";
import Icon from "../shared/Icon.jsx";
import Notice from "../shared/Notice.jsx";
import PasswordField from "../shared/PasswordField.jsx";
import ValidatedForm from "../shared/ValidatedForm.jsx";
import ThemeButton from "./ThemeButton.jsx";

const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 128;

// The first page: sign in, or create an account.

export default function SignInPage({ session, theme }) {
  const [isNewAccount, setIsNewAccount] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (isSending) return undefined;
    const details = Object.fromEntries(new FormData(event.currentTarget));
    setIsSending(true);
    setError(null);
    try {
      await session.signIn(isNewAccount ? "register" : "login", details);
      return undefined;
    } catch (problem) {
      setError(problem);
      setIsSending(false);
      return { error: problem };
    }
  }

  // ValidatedForm already shows errors that belong to one field.
  const isGeneralError = error && error.fields.length === 0;
  const buttonText = isNewAccount ? "Create account" : "Sign in";

  return (
    <main className="sign-in" id="main-content">
      <div className="sign-in-top">
        <div className="logo">
          <span className="logo-mark">
            <Icon name="pill" />
          </span>
          MediMate
        </div>
        <ThemeButton isDark={theme.isDark} onToggle={theme.toggleTheme} />
      </div>

      <section className="card">
        <div>
          <h1>{isNewAccount ? "Create an account" : "Welcome back"}</h1>
          <p className="small">
            Keep medicines, doses and refills in one place, for yourself or for
            someone you care for.
          </p>
        </div>
        {session.connectionError && (
          <Notice
            action={
              <Button onClick={session.reconnect}>Reconnect to server</Button>
            }
          >
            {session.connectionError}
          </Notice>
        )}
        {isGeneralError && <Notice>{error.message}</Notice>}

        <ValidatedForm className="form" onSubmit={submit}>
          <Field label="Email">
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </Field>
          <PasswordField
            label="Password"
            hint={
              isNewAccount
                ? `At least ${PASSWORD_MIN_LENGTH} characters`
                : undefined
            }
            name="password"
            autoComplete={isNewAccount ? "new-password" : "current-password"}
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
          />
          {isNewAccount && (
            <Field label="Your name">
              <input
                name="displayName"
                autoComplete="name"
                required
                maxLength={100}
              />
            </Field>
          )}
          <Button
            kind="go"
            type="submit"
            isBusy={isSending}
            disabled={!session.isConnected}
          >
            {isSending ? "Please wait…" : buttonText}
          </Button>
        </ValidatedForm>

        <Button
          kind="quiet"
          disabled={isSending}
          onClick={() => {
            setIsNewAccount(!isNewAccount);
            setError(null);
          }}
        >
          {isNewAccount
            ? "Already registered? Sign in"
            : "Create a new account"}
        </Button>
      </section>
    </main>
  );
}
