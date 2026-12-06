# Hyeokpedia

글을 작성하고 명시적으로 발행하는 기술 블로그입니다. 독자는 공개된 글, 용어 사전, 지식 연결을 탐색할 수 있습니다.

- `apps/api` — Java 21, Spring Boot, PostgreSQL, Flyway
- `apps/web` — Node.js 24, Next.js, TypeScript

## 로컬 실행

1. PostgreSQL에 개발용 데이터베이스와 계정을 만듭니다. `.env.example`을 참고해 연결 정보와 `OWNER_ID`를 설정합니다.
2. `apps/api`에서 `./gradlew bootJar`를 실행한 뒤 `OWNER_HASH_JAR`에 생성된 JAR 경로를 지정하고 `./owner-password-hash.sh`로 관리자 비밀번호 해시를 생성합니다. `OWNER_PASSWORD_HASH`에 설정한 뒤 개발 환경 변수를 내보내고 `./gradlew bootRun`을 실행합니다.
3. `apps/web`에서 `npm ci`와 `npm run dev`를 실행합니다. 웹은 기본적으로 `http://localhost:3000`에서 열리며 API의 기본 주소는 `http://localhost:8080`입니다.

공개본에는 앱 코드와 로컬 개발 설정 예시가 포함되어 있습니다. 운영 데이터, 이력서, 글 원고, 별도 놀이터 실험은 포함하지 않았습니다.

## 라이선스

자체 프로그램 코드는 [MIT](LICENSE)입니다. 제3자 구성 요소의 적용 범위는 [라이선스 적용 범위](LICENSE-SCOPE.md)를 참고하세요.
