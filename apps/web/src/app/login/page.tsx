import { LoginState, type LoginError } from "./login-state";
import styles from "./page.module.css";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const error = isLoginError(params.error) ? params.error : undefined;

  return (
    <main className={styles.main}>
      <LoginState error={error} />
    </main>
  );
}

function isLoginError(value: string | undefined): value is LoginError {
  return value === "denied" || value === "oauth" || value === "session-expired";
}
