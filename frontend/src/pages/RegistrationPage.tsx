import { useState, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import { registerUser, type RegisterResult } from "../api/register";
import styles from "./RegistrationPage.module.scss";

type RegistrationPageProps = { onRegistered: () => void }; // the app shows the sign-in page, which says the account was created

export default function RegistrationPage({
  onRegistered,
}: RegistrationPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<RegisterResult | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setResult(null);
    try {
      const registerResult = await registerUser(email, password);
      if (registerResult.ok) {
        onRegistered();
      } else {
        setResult(registerResult);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <Link to="/" className={styles.brand}>
        <span className={styles.logo} aria-hidden="true">
          S
        </span>
        SpendWise
      </Link>
      <form className={styles.card} onSubmit={handleSubmit}>
        <Link
          to="/"
          className={styles.close}
          aria-label="Close and go back to the home page"
        >
          ×
        </Link>
        <h1 className={styles.title}>Sign up</h1>
        <p className={styles.subtitle}>
          Create your account to start understanding your money.
        </p>
        <div className={styles.field}>
          <label htmlFor="email" className={styles.label}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            className={styles.input}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="password" className={styles.label}>
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            aria-describedby="password-hint"
            className={styles.input}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id="password-hint" className={styles.hint}>
            At least 8 characters
          </p>
        </div>
        <button type="submit" className={styles.button} disabled={pending}>
          Sign up
        </button>
        {result && !result.ok && (
          <p role="alert" className={styles.error}>
            {result.message}
          </p>
        )}
        <p className={styles.switch}>
          Already have an account? <Link to="/signin">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
