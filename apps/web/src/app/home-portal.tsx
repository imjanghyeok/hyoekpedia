import { PublicLink as Link } from "./public-link";
import styles from "./home-portal.module.css";

const spaces = [
  { title: "Main", description: "지식의 우주로, 메인", href: "/main" },
  { title: "Journal", description: "개발의 기록과 생각", href: "/journal" },
  { title: "Projects", description: "아이디어를 실제로", href: "/projects" },
  { title: "Dictionary", description: "개발 개념과 용어 사전", href: "/dictionary" },
  { title: "About", description: "이 공간과 만든 사람", href: "/about" },
];

const icons = [
  "m3 10 9-7 9 7v11h-6v-7H9v7H3z",
  "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6",
  "m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  "M12 5v16M2 4c4-1 7-1 10 1 3-2 6-2 10-1v15c-4-1-7-1-10 2-3-3-6-3-10-2z",
  "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M3 21v-3c0-7 18-7 18 0v3z",
];

export function HomePortal() {
  return (
    <section className={styles.portal} aria-labelledby="home-title">
      <div className={styles.hero}>
        <svg className={styles.orbit} viewBox="0 0 150 64" aria-hidden="true">
          <ellipse
            cx="75"
            cy="33"
            rx="66"
            ry="15"
            transform="rotate(-18 75 33)"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path d="m73 8 6 16 16 6-16 6-6 16-6-16-16-6 16-6z" fill="currentColor" />
          <circle cx="14" cy="31" r="2.3" fill="currentColor" />
          <circle cx="131" cy="47" r="1.7" fill="currentColor" />
        </svg>
        <h1 id="home-title">
          <span>A library of</span> <span>things figured out.</span>
        </h1>
        <p>배우고 만들며 이해한 것들을 기록하고 나눕니다.</p>
      </div>
      <nav className={styles.destinations} aria-label="주요 공간">
        <ul>
          {spaces.map((space, index) => (
            <li key={space.title}>
              <Link href={space.href} className={styles.entry}>
                <h2>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d={icons[index]} />
                  </svg>
                  {space.title}
                </h2>
                <p>{space.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
