import styles from "./visual-explanations.module.css";

export default function VisualExplanationsLoading() {
  return (
    <main className={styles.main}>
      <p role="status">Loading private visual projects…</p>
    </main>
  );
}
