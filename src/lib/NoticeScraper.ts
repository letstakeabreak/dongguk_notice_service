import axios from 'axios';
import * as cheerio from 'cheerio';
import { sanitizeNoticeHtml } from './NoticeHtml';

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
    content?: string;
    attachments?: Attachment[];
}

export class NoticeScraper {
    private static readonly BASE_URL = 'https://www.dongguk.edu';
    private static readonly USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

    /**
     * Fetches the list of notices from the general notice board.
     * @param maxCount The approximate number of notices to fetch (default: 20)
     */
    public async fetchGeneralNotices(maxCount: number = 20): Promise<Notice[]> {
        const notices: Notice[] = [];
        const seenIds = new Set<string>();
        let pageIndex = 1;

        while (notices.length < maxCount) {
            // Check if we have enough
            if (notices.length >= maxCount) break;

            const url = `${NoticeScraper.BASE_URL}/article/GENERALNOTICES/list?pageIndex=${pageIndex}`;

            try {
                const data = await this.getPageData(url);
                const $ = cheerio.load(data);

                if ($('title').text().includes('에러 페이지')) {
                    console.warn(`Encountered error page at index ${pageIndex}, stopping.`);
                    break;
                }

                const currentBatchSize = notices.length;

                $('.board_list ul li').each((_, element) => {
                    if (notices.length >= maxCount) return false; // break cheerio loop

                    const $el = $(element);
                    const titleEl = $el.find('p.tit');
                    titleEl.find('span.mobile').remove();

                    const title = titleEl.text().trim();
                    const date = $el.find('.info span').first().text().trim();
                    const onclick = $el.find('a').attr('onclick') || '';
                    const idMatch = onclick.match(/goDetail\('?(\d+)'?\)/);
                    const id = idMatch ? idMatch[1] : '';

                    if (id && title && !seenIds.has(id)) {
                        seenIds.add(id);
                        notices.push({
                            id,
                            title,
                            date,
                            link: `${NoticeScraper.BASE_URL}/article/GENERALNOTICES/detail/${id}`,
                            category: 'GENERALNOTICES'
                        });
                    }
                });

                // If no new notices were added in this page, we might have reached the end or empty page
                if (notices.length === currentBatchSize) {
                    console.info(`No new notices found on page ${pageIndex}, stopping.`);
                    break;
                }

                pageIndex++;

                // Safety break to prevent infinite loops if something goes wrong
                if (pageIndex > 20) break;

            } catch (e) {
                console.error(`Failed to fetch page ${pageIndex}`, e);
                break;
            }
        }

        return notices;
    }

    /**
     * Fetches the full content and attachments of a specific notice.
     */
    public async fetchNoticeDetail(notice: Notice): Promise<{ content: string; attachments: Attachment[] }> {
        try {
            const data = await this.getPageData(notice.link);
            const $ = cheerio.load(data);

            // Broaden selector set to handle site variants
            const contentSelectors = ['.view_cont', '.board_view_cont', '.view_con', '.content', '.article-body', '.articleContent', '#content', '.board_view'];
            let contentEl: cheerio.Cheerio<any> | null = null;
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
                // As a last resort, use the body and attempt to extract meaningful parts
                contentEl = $('body');
            }

            // Post-process HTML: Fix relative URLs
            contentEl.find('img').each((_, img) => {
                const src = $(img).attr('src');
                if (src && src.startsWith('/')) {
                    $(img).attr('src', `${NoticeScraper.BASE_URL}${src}`);
                }
            });

            contentEl.find('a').each((_, a) => {
                const href = $(a).attr('href');
                if (href && href.startsWith('/')) {
                    $(a).attr('href', `${NoticeScraper.BASE_URL}${href}`);
                }
            });

            const attachments: Attachment[] = [];

            // 1) Existing file list format (downGO usage)
            $('.view_files ul li a').each((_, a) => {
                const $a = $(a);
                const anchorText = $a.text().trim();
                const href = $a.attr('href') || '';

                // downGO('filename', 'filepath', 'filesysname') — allow commas/parentheses in filename
                const downGOMatch = href.match(/downGO\('?(.*?)'?,\s*'?(.*?)'?,\s*'?(.*?)'?\)/);
                if (downGOMatch) {
                    const [, rawFileName, filePath, fileSysName] = downGOMatch;
                    const fileName = decodeURIComponent(rawFileName);
                    const downloadUrl = `${NoticeScraper.BASE_URL}/cmmn/fileDown.do?filename=${encodeURIComponent(fileName)}&filepath=${filePath}&filerealname=${fileSysName}`;
                    // use anchor text as friendly name if available
                    const friendlyName = anchorText || fileName || fileSysName;
                    if (!attachments.find(a => a.url === downloadUrl)) attachments.push({ name: friendlyName, url: downloadUrl });
                }
            });

            // 2) Generic anchors within the content: look for likely downloadable links (direct hrefs, fileDown endpoints, common file extensions)
            contentEl.find('a[href]').each((_, a) => {
                const $a = $(a);
                let href = $a.attr('href') || '';
                if (!href) return;

                // Resolve relative urls
                if (href.startsWith('/')) href = `${NoticeScraper.BASE_URL}${href}`;

                // Skip javascript pseudo-links except downGO (they were handled above)
                if (href.startsWith('javascript:') && !/downGO\(/.test(href)) return;

                // Normalize name fallback
                const name = $a.text().trim() || decodeURIComponent((href.split('/').pop() || '')).replace(/\?.*$/, '') || 'attachment';

                // Avoid duplicates by URL
                if (attachments.find((att) => att.url === href)) return;

                // Heuristics for downloadable files
                const downloadable = /\.(pdf|docx?|xlsx?|pptx?|hwp|zip|rar|7z|jpg|jpeg|png|gif|txt|csv)(\?|$)/i.test(href)
                    || /cmmn\/fileDown/.test(href)
                    || /downGO\(/.test(href)
                    || /fileDown\.do/.test(href)
                    || /fileDownload/.test(href)
                    ;

                if (downloadable) {
                    attachments.push({ name, url: href });
                }
            });

            // 3) Look for download patterns in onclick handlers or elements nearby that may not have direct hrefs
            contentEl.find('[onclick]').each((_, el) => {
                const $el = $(el);
                const onclick = $el.attr('onclick') || '';

                // downGO('filename', 'filepath', 'filesysname') -- already handled but double check
                const downGOMatch = onclick.match(/downGO\('?(.*?)'?,\s*'?(.*?)'?,\s*'?(.*?)'?\)/);
                if (downGOMatch) {
                    const [, fileName, filePath, fileRealName] = downGOMatch;
                    const downloadUrl = `${NoticeScraper.BASE_URL}/cmmn/fileDown.do?filename=${encodeURIComponent(fileName)}&filepath=${filePath}&filerealname=${fileRealName}`;
                    if (!attachments.find(a => a.url === downloadUrl)) attachments.push({ name: fileName, url: downloadUrl });
                    return;
                }

                // window.open('/cmmn/fileDown.do?…') or window.open('https://...')
                const winOpenMatch = onclick.match(/window\.open\(['"]([^'"]+)['"]/);
                if (winOpenMatch) {
                    let href = winOpenMatch[1];
                    if (href.startsWith('/')) href = `${NoticeScraper.BASE_URL}${href}`;
                    const name = $el.text().trim() || href.split('/').pop() || 'attachment';
                    if (!attachments.find(a => a.url === href)) attachments.push({ name, url: href });
                    return;
                }

                // common custom downloader functions (fn_fileDown(123), downloadFile('id')) — try to find related anchor or form
                const idMatch = onclick.match(/(fn_fileDown|downloadFile)\((\d+)\)/i);
                if (idMatch) {
                    const id = idMatch[2];
                    // best effort: try to find an anchor nearby with fileDown in href or a data-file attribute
                    const nearby = $el.closest('li, div, td');
                    const anchor = nearby.find('a[href*="fileDown"], a[href*="cmmn"]').first();
                    if (anchor.length) {
                        let href = anchor.attr('href') || '';
                        if (href.startsWith('/')) href = `${NoticeScraper.BASE_URL}${href}`;
                        const name = anchor.text().trim() || href.split('/').pop() || `attachment-${id}`;
                        if (!attachments.find(a => a.url === href)) attachments.push({ name, url: href });
                        return;
                    }
                }
            });

            // 4) Additional locations: other file lists/selectors used across site variants
            const extraSelectors = ['.file_list a', '.notice_file a', '.attach a', '.fileBox a', 'table.attachments a'];
            extraSelectors.forEach((sel) => {
                contentEl.find(sel).each((_, a) => {
                    const $a = $(a);
                    let href = $a.attr('href') || '';
                    if (!href) return;
                    if (href.startsWith('/')) href = `${NoticeScraper.BASE_URL}${href}`;
                    const name = $a.text().trim() || href.split('/').pop() || 'attachment';
                    if (!attachments.find((att) => att.url === href)) {
                        attachments.push({ name, url: href });
                    }
                });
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
                finalHtml = '내용을 불러올 수 없습니다.';
            }

            return {
                content: sanitizeNoticeHtml(finalHtml),
                attachments
            };
        } catch (error) {
            console.error(`Error fetching detail for notice ${notice.id}:`, error);
            return {
                content: '상세 내용을 가져오는 중에 오류가 발생했습니다.',
                attachments: []
            };
        }
    }

    /**
     * Utility to fetch HTML with proper headers.
     */
    private async getPageData(url: string): Promise<string> {
        const target = new URL(url);
        if (target.origin !== NoticeScraper.BASE_URL || target.username || target.password) {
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
                'Referer': NoticeScraper.BASE_URL
            }
        });
        return data;
    }
}
