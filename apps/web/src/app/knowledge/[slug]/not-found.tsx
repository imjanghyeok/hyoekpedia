import Link from "next/link";

import styles from "../knowledge.module.css";

export default function PublicDocumentNotFound() {
  return (
    <main className={styles.notFound}>
      <p className={styles.maturity}>404</p>
      <h1>Document not found</h1>
      <p>This public knowledge document is not available.</p>
      <Link href="/">Browse public knowledge</Link>
    </main>
  );
}
