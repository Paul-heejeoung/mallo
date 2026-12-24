// 사용자에게 들리는 말에 나오면 안 되는 낱말과 바꿀 말.
export const PLAIN = [
  [/API\s?key/gi, 'API 키'],
  [/액세스\s?토큰|access\s?token/gi, 'API 키'],
  [/MCP\s?서버|MCP/g, '연결된 서비스'],
  [/커넥터|connector/gi, '연결된 서비스'],
  [/OAuth/gi, '로그인으로 연결'],
  [/LLM/g, 'AI'],
  [/프롬프트|prompt/gi, '요청'],
  [/크레딧|credits?\b/gi, '요금'],
  [/토큰|tokens?\b/gi, '사용량'],
  [/URL/g, '링크'],
  [/브라우저(는|가|를|로|와)?(?![가-힣])/g, (_, p) => `인터넷 앱${{ 는: '은', 가: '이', 를: '을', 로: '으로', 와: '과' }[p] ?? ''}`], [/브라우저/g, '인터넷 앱'],
  [/엔드포인트|endpoint/gi, '접속 주소'],
];
export const BANNED = /API(?! 키)|MCP|OAuth|LLM|토큰|엔드포인트|프롬프트|크레딧|서버|브라우저|URL|파라미터|인스턴스|디폴트|클릭/i;
/** 억지로 풀어 써서 오히려 어색한 말. 휴대폰과 톡백이 쓰는 말(버튼, 연결, 다운로드, API 키)을 그대로 쓴다 (2026-12-25) */
export const ODD = /단추|열쇠|글쇠|누리집|잇기|잇는|이으[면시]|이을까|큰 인공지능|두드[리려]|내려받|새 판|작은 도우미|까닭|배우는 데 쓰/;
export const plain = (s) => PLAIN.reduce((t, [re, w]) => t.replace(re, w), s);
