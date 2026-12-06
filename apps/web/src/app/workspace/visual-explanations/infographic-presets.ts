import {
  SCENE_HEIGHT,
  SCENE_WIDTH,
  type VisualElement,
  type VisualScene,
} from "./visual-project-types";

/** Pedagogical example, never imported or published automatically. Every object remains editable. */
export function cookieSessionPreset(): VisualScene[] {
  return [false, true].map((revoked, index) => {
    const prefix = `cookies-${index + 1}`;
    function element(
      id: string,
      type: VisualElement["type"],
      content: string,
      x: number,
      y: number,
      width: number,
      height: number,
      layer = 1
    ): VisualElement {
      return {
        id: `${prefix}-${id}`,
        type,
        content,
        x,
        y,
        width,
        height,
        layer,
        locked: false,
        hidden: false,
      };
    }
    return {
      id: `${prefix}-scene`,
      width: SCENE_WIDTH,
      height: SCENE_HEIGHT,
      durationMillis: 8000,
      elements: [
        element(
          "heading",
          "TEXT",
          revoked ? "로그아웃: 서버 상태를 회수한다" : "쿠키는 식별자, 세션은 서버 상태",
          80,
          100,
          920,
          130
        ),
        element("browser", "BROWSER", "브라우저", 80, 320, 340, 250),
        element("cookie", "COOKIE", "SESSION = 예시 식별자", 80, 790, 340, 300),
        element(
          "server",
          "SERVER",
          revoked ? "서버: 이전 식별자 거부" : "서버: 세션 조회·권한 확인",
          660,
          790,
          340,
          300
        ),
        element(
          "store",
          "DATABASE",
          revoked ? "세션 상태: 무효화" : "세션 상태: 사용자·만료",
          660,
          1300,
          340,
          300
        ),
        element("request", "TEXT", "요청에 Cookie 헤더 전달", 430, 640, 500, 120),
        element(
          "lookup",
          "TEXT",
          revoked ? "서버 상태 회수" : "식별자로 상태 찾기",
          250,
          1170,
          620,
          90
        ),
        element(
          "boundary",
          "TEXT",
          revoked
            ? "쿠키만 삭제해도 이미 복사된 식별자가 회수되는 것은 아니다."
            : "브라우저는 식별자를 전달한다. 서버의 상태 저장 방식은 메모리·DB 등 구현에 따라 다르다.",
          80,
          1680,
          920,
          150
        ),
      ],
      connections: [
        {
          id: `${prefix}-browser-cookie`,
          fromElementId: `${prefix}-browser`,
          toElementId: `${prefix}-cookie`,
        },
        {
          id: `${prefix}-request-edge`,
          fromElementId: `${prefix}-cookie`,
          toElementId: `${prefix}-server`,
        },
        {
          id: `${prefix}-lookup-edge`,
          fromElementId: `${prefix}-server`,
          toElementId: `${prefix}-store`,
        },
      ],
      animations: [],
    };
  });
}
