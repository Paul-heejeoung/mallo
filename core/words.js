// 사용자에게 들리는 말에 나오면 안 되는 낱말과 바꿀 말.
export const PLAIN = [
  [/API\s?(?:키|key)/gi, '연결 열쇠'],
  [/액세스\s?토큰|access\s?token/gi, '연결 열쇠'],
  [/MCP\s?서버|MCP/g, '이어진 서비스'],
  [/커넥터|connector/gi, '이어진 서비스'],
  [/OAuth/gi, '로그인으로 잇기'],
  [/LLM/g, '큰 인공지능'],
  [/프롬프트|prompt/gi, '부탁 말'],
  [/크레딧|credits?\b/gi, '요금'],
  [/토큰|tokens?\b/gi, '사용량'],
  [/(?:URL|링크)/g, '인터넷 주소'],
  [/브라우저/g, '인터넷 창'],
  [/엔드포인트|endpoint/gi, '접속 주소'],
];
export const BANNED = /API|MCP|OAuth|LLM|토큰|엔드포인트|프롬프트|크레딧|서버|브라우저|URL|파라미터|인스턴스|디폴트|클릭/i;
export const plain = (s) => PLAIN.reduce((t, [re, w]) => t.replace(re, w), s);
