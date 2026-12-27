# 귓속말
텍스트 미스터리 게임. 배포 주소: https://moumzipgame1.github.io/whisper/

- `src/story.txt` 확정 대사 전체 + 진행 표시(`@`로 시작하는 줄). 글을 고칠 때는 여기만 고친다. 표시 설명은 `tools/compile.js` 맨 위
- `src/core.js` 진행, 조사, 엔딩 판정, 퍼즐 정답 / `src/puzzles.js` 퍼즐 조작 / `src/ui.js` 화면 / `src/fx.js` 소리 / `src/count.js` 누적 수
- 빌드: `node tools/build.js` → 맨 위 `index.html` 한 파일
- 검사: `node tools/simulate.js 300 [확정대사.txt]` (막힘, 엔딩 조합 전부, 안 나오는 대사, 확정본과 비교)
- 그림: `img/01.webp` ~ `img/22.webp` (png, jpg도 됨). 넣으면 빌드 없이 바로 바뀌고, 없으면 단색. 22는 아이템 9개를 3x3으로 모은 정사각형 그림
