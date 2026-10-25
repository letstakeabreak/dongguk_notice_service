/** The ten boards under the university's official notice menu. */
export const NOTICE_CATEGORIES = [
    { key: 'general', label: '일반', board: 'GENERALNOTICES', origin: 'https://www.dongguk.edu' },
    { key: 'academic', label: '학사', board: 'HAKSANOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'admissions', label: '입시', board: 'IPSINOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'scholarship', label: '장학', board: 'JANGHAKNOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'bid', label: '입찰', board: 'bid', origin: 'https://gm.dongguk.edu' },
    { key: 'international', label: '국제교류', board: 'INTEXNOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'international-students', label: '유학생', board: 'INTSTUNOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'academic-events', label: '학술', board: 'HAKSULNOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'safety', label: '안전', board: 'SAFENOTICE', origin: 'https://www.dongguk.edu' },
    { key: 'events', label: '행사', board: 'BUDDHISTEVENT', origin: 'https://www.dongguk.edu' },
] as const;

export type NoticeCategory = typeof NOTICE_CATEGORIES[number];
export type NoticeCategoryKey = NoticeCategory['key'];

/** Missing query parameters retain the original general-notice behavior. */
export function getNoticeCategory(value: string | null): NoticeCategory | undefined {
    return NOTICE_CATEGORIES.find(category => category.key === (value ?? 'general'));
}
