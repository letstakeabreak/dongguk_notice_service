import axios from 'axios';
import * as cheerio from 'cheerio';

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
     */
    public async fetchGeneralNotices(): Promise<Notice[]> {
        const url = `${NoticeScraper.BASE_URL}/article/GENERALNOTICES/list`;
        const data = await this.getPageData(url);
        const $ = cheerio.load(data);

        if ($('title').text().includes('에러 페이지')) {
            throw new Error('Received university error page');
        }

        const notices: Notice[] = [];
        const seenIds = new Set<string>();

        $('.board_list ul li').each((_, element) => {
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

        return notices;
    }

    /**
     * Fetches the full content and attachments of a specific notice.
     */
    public async fetchNoticeDetail(notice: Notice): Promise<{ content: string; attachments: Attachment[] }> {
        try {
            const data = await this.getPageData(notice.link);
            const $ = cheerio.load(data);

            const contentEl = $('.view_cont').length > 0 ? $('.view_cont') : $('.board_view_cont');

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
            $('.view_files ul li a').each((_, a) => {
                const $a = $(a);
                const name = $a.text().trim();
                const href = $a.attr('href') || '';

                // downGO('filename', 'filepath', 'filesysname')
                const downGOMatch = href.match(/downGO\('?(.*?)'?, '?(.*?)'?, '?(.*?)'?\)/);
                if (downGOMatch) {
                    const [, fileName, filePath, fileRealName] = downGOMatch;
                    const downloadUrl = `${NoticeScraper.BASE_URL}/cmmn/fileDown.do?filename=${encodeURIComponent(fileName)}&filepath=${filePath}&filerealname=${fileRealName}`;
                    attachments.push({ name: fileName, url: downloadUrl });
                }
            });

            return {
                content: contentEl.html() || '내용을 불러올 수 없습니다.',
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
        const { data } = await axios.get(url, {
            headers: {
                'User-Agent': NoticeScraper.USER_AGENT,
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
                'Referer': NoticeScraper.BASE_URL
            }
        });
        return data;
    }
}
