import axios from 'axios';
import * as cheerio from 'cheerio';
import { sanitizeNoticeHtml } from './NoticeHtml';
import { universityAttachmentFromScript, universityDownloadUrl } from './RequestSecurity';
import { getNoticeCategory, NOTICE_CATEGORIES, type NoticeCategoryKey } from './notice-categories';

export interface Attachment {
    name: string;
    url: string;
}

export interface Notice {
    id: string;
    title: string;
    date: string;
    link: string;
    category: string;
    /** An explicit positive list marker; omission means unknown, not no attachments. */
    hasAttachment?: boolean;
    content?: string;
    attachments?: Attachment[];
}

export class NoticeScraper {
    private static readonly USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

    /**
     * Fetches the list of notices from the general notice board.
     * @param maxCount The approximate number of notices to fetch (default: 20)
     */
    public async fetchGeneralNotices(maxCount: number = 20): Promise<Notice[]> {
        return this.fetchNotices('general', maxCount);
    }

    /** Fetch one allowlisted board; never fan out across categories. */
    public async fetchNotices(categoryKey: NoticeCategoryKey, maxCount: number = 20): Promise<Notice[]> {
        const category = getNoticeCategory(categoryKey);
        if (!category) throw new Error('Invalid notice category');
        const notices: Notice[] = [];
        const seenIds = new Set<string>();
        let pageIndex = 1;
        let lastPageSize = maxCount;

        while (notices.length < maxCount && pageIndex <= 20) {
            // Read the first page alone, then prefetch at most three pages.
            // Consume them in board order so pinned duplicates and early endings stay stable.
            const batchSize = Math.min(3, Math.ceil((maxCount - notices.length) / lastPageSize), 21 - pageIndex);
            const pageIndexes = Array.from({ length: batchSize }, (_, offset) => pageIndex + offset);
            const pages = await Promise.allSettled(pageIndexes.map(index =>
                this.getPageData(`${category.origin}/article/${category.board}/list?pageIndex=${index}`)
            ));

            for (const page of pages) {
                try {
                    if (page.status === 'rejected') throw page.reason;
                    const data = page.value;
                    const $ = cheerio.load(data);

                    if ($('title').text().includes('에러 페이지')) {
                        throw new Error(`University returned an error page at index ${pageIndex}`);
                    }

                    const bid = category.key === 'bid';
                    if (!$(bid ? 'table.board' : '.board_list').length) throw new Error('Notice board markup missing');
                    const currentBatchSize = notices.length;
                    const attachmentSelector = bid ? 'td.td_file > .has_file[title="첨부파일 있음"]' : '.etc > .file[title="첨부파일 있음"]';

                    $(bid ? 'table.board > tbody > tr' : '.board_list ul li').each((_, element) => {
                        if (notices.length >= maxCount) return false; // break cheerio loop

                        const $el = $(element);
                        const titleEl = $el.find(bid ? 'td.td_tit a' : 'p.tit');
                        titleEl.find('span.mobile').remove();

                        const title = titleEl.text().trim();
                        const sourceDate = bid ? $el.find('td').toArray().map(cell => $(cell).text().trim()).find(value => /^\d{4}[-.]\d{2}[-.]\d{2}\.?$/.test(value)) ?? '' : $el.find('.info span').first().text().trim();
                        const date = /^\d{4}-\d{2}-\d{2}$/.test(sourceDate) ? `${sourceDate.replaceAll('-', '.')}.` : sourceDate;
                        const anchor = bid ? titleEl : $el.find('a').first();
                        const onclick = anchor.attr('onclick') || '';
                        const idMatch = onclick.match(/goDetail\('?([0-9]{1,20})'?\)/);
                        let id = idMatch ? idMatch[1] : '';
                        if (!id && anchor.attr('href')) {
                            try {
                                const href = new URL(anchor.attr('href')!, category.origin);
                                if (href.origin === category.origin) id = href.pathname.match(new RegExp(`^/article/${category.board}/detail/(\\d{1,20})$`))?.[1] ?? '';
                            } catch { /* Ignore malformed source links. */ }
                        }

                        if (id && title && !seenIds.has(id)) {
                            seenIds.add(id);
                            notices.push({
                                id,
                                title,
                                date,
                                link: `${category.origin}/article/${category.board}/detail/${id}`,
                                category: category.board,
                                ...($el.find(attachmentSelector).length ? { hasAttachment: true } : {}),
                            });
                        }
                    });

                    // If no new notices were added in this page, we might have reached the end or empty page
                    if (notices.length === currentBatchSize) {
                        console.info(`No new notices found on page ${pageIndex}, stopping.`);
                        return notices;
                    }

                    lastPageSize = notices.length - currentBatchSize;
                    pageIndex++;
                    if (notices.length >= maxCount) return notices;

                } catch (e) {
                    throw new Error(`Failed to fetch notice page ${pageIndex}`, { cause: e });
                }
            }
        }

        return notices;
    }

    /**
     * Fetches the full content and attachments of a specific notice.
     */
    public async fetchNoticeDetail(notice: Notice): Promise<{ content: string; attachments: Attachment[] }> {
        try {
            const category = NOTICE_CATEGORIES.find(item => item.board === notice.category);
            if (!category || !/^\d{1,20}$/.test(notice.id)) throw new Error('Invalid notice category or id');
            const detailUrl = `${category.origin}/article/${category.board}/detail/${notice.id}`;
            if (notice.link !== detailUrl) throw new Error('Invalid notice detail URL');
            const data = await this.getPageData(detailUrl);
            const $ = cheerio.load(data);

            // Broaden selector set to handle site variants
            const contentSelectors = ['.view_cont', '.board_view_cont', '.view_con', '.content', '.article-body', '.articleContent', '#content', '.board_view'];
            let contentEl: ReturnType<typeof $> | null = null;
            for (const sel of contentSelectors) {
                if ($(sel).length) {
                    const candidate = $(sel);
                    // prefer selectors with some textual content or images
                    if ((candidate.text() || '').trim().length > 20 || candidate.find('img').length > 0) {
                        contentEl = candidate;
                        break;
                    }
                    // otherwise keep as fallback
                    if (!contentEl) contentEl = candidate;
                }
            }
            if (!contentEl) {
                throw new Error('Notice content markup missing');
            }

            // Post-process HTML: Fix relative URLs
            contentEl.find('img').each((_, img) => {
                const src = $(img).attr('src');
                if (src && src.startsWith('/')) {
                    $(img).attr('src', new URL(src, category.origin).href);
                }
            });

            contentEl.find('a').each((_, a) => {
                const href = $(a).attr('href');
                if (href && href.startsWith('/')) {
                    $(a).attr('href', new URL(href, category.origin).href);
                }
            });

            const attachments: Attachment[] = [];

            const addAttachment = (name: string, value: string) => {
                try {
                    const url = universityDownloadUrl(new URL(value, category.origin).href);
                    url.searchParams.sort();
                    if (!attachments.some(file => file.url === url.href)) {
                        attachments.push({ name: name || url.searchParams.get('filename') || 'attachment', url: url.href });
                    }
                } catch { /* Only supported university download links can use the proxy. */ }
            };
            const fileElements = $('.view_files a, .file_list a, .notice_file a, .attach a, .fileBox a, table.attachments a')
                .add(contentEl.find('a[href], [onclick]'));
            fileElements.each((_, element) => {
                const file = $(element);
                const name = file.text().trim();
                for (const value of [file.attr('href') || '', file.attr('onclick') || '']) {
                    const scripted = universityAttachmentFromScript(value, category.origin);
                    if (scripted) {
                        addAttachment(name || scripted.name, scripted.url);
                        continue;
                    }
                    const opened = value.match(/\bwindow\.open\(\s*(['"])(.*?)\1/);
                    addAttachment(name, opened?.[2] || value);
                }
            });

            // If the selected content element is empty-ish, try to assemble content from images or other parts
            let finalHtml = contentEl.html() || '';
            const textOnly = contentEl.text() ? contentEl.text().trim() : '';
            if ((!finalHtml || textOnly.length < 20) && contentEl.find('img').length > 0) {
                // build a simple gallery of images as fallback
                const imgs: string[] = [];
                contentEl.find('img').each((_, img) => {
                    const src = $(img).attr('src');
                    if (src) imgs.push(`<img src="${src}" style="max-width:100%;height:auto;margin-bottom:0.75rem;"/>`);
                });
                if (imgs.length) {
                    finalHtml = imgs.join('\n');
                }
            }

            if (!finalHtml || (finalHtml && finalHtml.trim().length === 0)) {
                if (!attachments.length) throw new Error('Notice content is empty');
            }

            return {
                content: sanitizeNoticeHtml(finalHtml),
                attachments
            };
        } catch (error) {
            throw new Error(`Failed to fetch notice detail ${notice.id}`, { cause: error });
        }
    }

    /**
     * Utility to fetch HTML with proper headers.
     */
    private async getPageData(url: string): Promise<string> {
        const target = new URL(url);
        const category = NOTICE_CATEGORIES.find(item => item.origin === target.origin && (
            target.pathname === `/article/${item.board}/list` || new RegExp(`^/article/${item.board}/detail/\\d{1,20}$`).test(target.pathname)
        ));
        const query = [...target.searchParams];
        const validQuery = target.pathname.endsWith('/list') ? query.length === 1 && query[0][0] === 'pageIndex' && /^(?:[1-9]|1\d|20)$/.test(query[0][1]) : query.length === 0;
        if (!category || !validQuery || target.username || target.password || target.hash) {
            throw new Error('Invalid notice URL');
        }
        const { data } = await axios.get(url, {
            timeout: 10_000,
            maxRedirects: 0,
            maxContentLength: 2 * 1024 * 1024,
            responseType: 'text',
            headers: {
                'User-Agent': NoticeScraper.USER_AGENT,
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Referer': category.origin
            }
        });
        return data;
    }
}
