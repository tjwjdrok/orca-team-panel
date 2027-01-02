// 팀 구성. 봇 홈 폴더 이름으로 찾는다. 총괄은 목록에 없는 봇이라 폴더 이름을 적지 않는다.
export const LEAD = { slug: 'lead', role: '총괄', avatar: 'L2' }

export const GROUPS = [
  { title: '기획·설계', members: [
    { slug: 'pm', parent: LEAD.slug, role: '개발 계획, 일정', avatar: 'F1' },
    { slug: 'architect', parent: LEAD.slug, role: '전체 구조, 설계 검토', avatar: 'T1' }
  ] },
  { title: 'AI 개발', members: [
    { slug: 'ai-main', parent: LEAD.slug, role: '질문 이해, 기억, 답변', avatar: 'K2' },
    { slug: 'ai-sub', parent: 'ai-main', role: '데이터 조회', avatar: 'J1' },
    { slug: 'ai-expert', parent: 'ai-main', role: '전문가 검색', avatar: 'K1' }
  ] },
  { title: '서비스 개발', members: [
    { slug: 'backend', parent: LEAD.slug, role: '서버, 권한, 배포 준비', avatar: 'I1' },
    { slug: 'frontend', parent: LEAD.slug, role: '화면', avatar: 'E1' },
    { slug: 'dba', parent: LEAD.slug, role: '데이터 대조, 적재', avatar: 'F1' }
  ] },
  { title: '검증', members: [
    { slug: 'qa', parent: LEAD.slug, role: '회귀 확인', avatar: 'J1' }
  ] },
  { title: '지원', members: [
    { slug: 'junior-claude', parent: LEAD.slug, role: '개발·검증 지원', avatar: 'T1' },
    { slug: 'junior-codex', parent: LEAD.slug, role: '개발·검증 지원', avatar: 'E1' }
  ] }
]
