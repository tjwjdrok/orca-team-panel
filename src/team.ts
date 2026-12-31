// 팀 구성. 봇 홈 폴더 이름으로 찾는다. 그림은 Orca 기본 봇 그림의 이름이다.
export const LEAD = { role: '총괄', avatar: 'L2' }
export const MEMBERS = [
  { slug: 'pm', role: '개발 계획, 일정', avatar: 'F1' },
  { slug: 'architect', role: '전체 구조, 설계 검토', avatar: 'T1' },
  { slug: 'ai-main', role: '질문 이해, 기억, 답변', avatar: 'K2' },
  { slug: 'ai-sub', role: '데이터 조회', avatar: 'J1' },
  { slug: 'backend', role: '서버, 권한, 배포 준비', avatar: 'I1' },
  { slug: 'frontend', role: '화면', avatar: 'E1' },
  { slug: 'dba', role: '데이터 대조, 적재', avatar: 'F1' },
  { slug: 'qa', role: '회귀 확인', avatar: 'J1' }
]
