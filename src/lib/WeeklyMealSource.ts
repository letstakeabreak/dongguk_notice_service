import axios from 'axios';
import * as cheerio from 'cheerio';
import { validMealDate } from './MealScraper';
import { mealImageUrl } from './MealMedia';
import { universityAttachmentFromScript, universityDownloadUrl } from './RequestSecurity';
import type { MealWeek, WeeklyMealDocument, WeeklyMealProvider } from '../types/meals';

const SOURCES = {
    namsan: { origin: 'https://dorm.dongguk.edu', board: 'food', rows: 'table.board > tbody > tr', title: 'td.td_tit a', filePrefix: '/dorm/files/article/food/' },
    dflex: { origin: 'https://www.dongguk.edu', board: 'FOODDFLEX', rows: '.board_list ul li', title: 'p.tit', filePrefix: '/files/article/FOODDFLEX/' },
} as const;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
type Candidate = { id: string; title: string; week: MealWeek; sourceUrl: string };

function titleWeek(title: string): MealWeek | null {
    const match = title.match(/(\d{4}|\d{2})[.\/-](\d{1,2})[.\/-](\d{1,2})\.?\s*[~～–—-]\s*(\d{4}|\d{2})[.\/-](\d{1,2})[.\/-](\d{1,2})/);
    if (!match || !/주간/.test(title)) return null;
    const date = (year: string, month: string, day: string) => `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const week = { start: date(match[1], match[2], match[3]), end: date(match[4], match[5], match[6]) };
    if (!validMealDate(week.start) || !validMealDate(week.end)) return null;
    const days = (Date.parse(week.end) - Date.parse(week.start)) / 86_400_000;
    return days >= 0 && days <= 6 ? week : null;
}

async function htmlAt(url: string): Promise<string> {
    const { data } = await axios.get<ArrayBuffer>(url, {
        timeout: 10_000, maxRedirects: 0, maxContentLength: MAX_HTML_BYTES, responseType: 'arraybuffer',
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: new URL(url).origin },
    });
    const bytes = new Uint8Array(data);
    if (!bytes.byteLength || bytes.byteLength > MAX_HTML_BYTES) throw new Error('Weekly meal HTML unavailable');
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function fetchWeeklyMealDocument(provider: WeeklyMealProvider, date: string): Promise<WeeklyMealDocument> {
    if (!Object.hasOwn(SOURCES, provider) || !validMealDate(date)) throw new Error('Invalid weekly meal request');
    const source = SOURCES[provider];
    const listUrl = `${source.origin}/article/${source.board}/list`;
    const list = cheerio.load(await htmlAt(listUrl));
    if (!list(provider === 'namsan' ? 'table.board' : '.board_list').length) throw new Error('Weekly meal list markup missing');
    const candidates: Candidate[] = [];
    const seen = new Set<string>();
    list(source.rows).slice(0, 30).each((_, row) => {
        const element = list(row);
        const titleNode = element.find(source.title).first().clone();
        titleNode.find('span.mobile').remove();
        const title = clean(titleNode.text());
        const week = titleWeek(title);
        const anchor = provider === 'namsan' ? element.find('td.td_tit a').first() : element.find('a').first();
        let id = anchor.attr('onclick')?.match(/\bgoDetail\(\s*['"]?(\d{1,20})['"]?\s*\)/)?.[1];
        if (!id && anchor.attr('href')) {
            try {
                const link = new URL(anchor.attr('href')!, source.origin);
                if (link.origin === source.origin && !link.username && !link.password && !link.hash) id = link.pathname.match(new RegExp(`^/article/${source.board}/detail/(\\d{1,20})$`))?.[1];
            } catch { /* A malformed row cannot become a fetch target. */ }
        }
        if (!id || !week || seen.has(id) || candidates.length >= 10) return;
        seen.add(id);
        candidates.push({ id, title, week, sourceUrl: `${source.origin}/article/${source.board}/detail/${id}` });
    });
    candidates.sort((a, b) => b.week.start.localeCompare(a.week.start));
    const selected = candidates.find(item => date >= item.week.start && date <= item.week.end) ?? candidates[0];
    if (!selected) throw new Error('Weekly meal period unavailable');

    const detail = cheerio.load(await htmlAt(selected.sourceUrl));
    const title = clean(detail('.board_view > .tit > p').first().text());
    const week = titleWeek(title);
    if (detail('#article_seq').attr('value') !== selected.id || title !== selected.title || !week || week.start !== selected.week.start || week.end !== selected.week.end) throw new Error('Weekly meal detail mismatch');
    const registered = clean(detail('.board_view > .tit .info').text()).match(/등록일\s*(\d{4})[.-](\d{2})[.-](\d{2})/);
    const publishedDate = registered ? `${registered[1]}-${registered[2]}-${registered[3]}` : '';
    if (!validMealDate(publishedDate)) throw new Error('Weekly meal publication date unavailable');
    const images: WeeklyMealDocument['images'] = [];
    detail('.view_cont img').each((_, image) => {
        if (images.length >= 3) return;
        try {
            const url = mealImageUrl(provider, new URL(detail(image).attr('src') || '', selected.sourceUrl).href).href;
            if (images.some(item => item.url === url)) return;
            const alt = clean(detail(image).attr('alt') || '');
            images.push({ url, alt: !alt || /^\d+$/.test(alt) ? title : alt });
        } catch { /* Only images from this provider's verified menu directory are usable. */ }
    });
    if (!images.length) throw new Error('Weekly meal image unavailable');
    const attachments: WeeklyMealDocument['attachments'] = [];
    detail('.view_files a').each((_, anchor) => {
        if (attachments.length >= 3) return;
        try {
            const href = detail(anchor).attr('href')?.trim() || '';
            const scripted = universityAttachmentFromScript(href, source.origin);
            const url = new URL(scripted?.url ?? href, selected.sourceUrl);
            const keys = ['filename', 'filepath', 'filerealname'];
            if (url.origin !== source.origin || [...url.searchParams.keys()].some(key => !keys.includes(key)) || keys.some(key => url.searchParams.getAll(key).length !== 1)) return;
            for (const key of keys) url.searchParams.set(key, url.searchParams.get(key)!.trim());
            if (url.searchParams.get('filepath') !== `${source.filePrefix}${selected.id}/` || !/^[a-z\d_-]{1,100}\.pdf$/i.test(url.searchParams.get('filerealname') || '')) return;
            const verified = universityDownloadUrl(url.href).href;
            const name = clean(detail(anchor).text()) || url.searchParams.get('filename')!;
            if (!/\.pdf$/i.test(name) || attachments.some(item => item.url === verified)) return;
            attachments.push({ name, url: verified });
        } catch { /* Untrusted attachment links do not block the verified meal image. */ }
    });
    return { title, publishedDate, week, sourceUrl: selected.sourceUrl, images, attachments };
}
