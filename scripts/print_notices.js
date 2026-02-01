const axios = require('axios');
const cheerio = require('cheerio');

async function list() {
  const url = 'https://www.dongguk.edu/article/GENERALNOTICES/list';
  const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const $ = cheerio.load(data);
  const rows = [];
  $('.board_list ul li').each((_, el) => {
    const $el = $(el);
    const title = $el.find('p.tit').text().trim().replace(/\n/g, ' ');
    const date = $el.find('.info span').first().text().trim();
    const onclick = $el.find('a').attr('onclick') || '';
    const idMatch = onclick.match(/goDetail\('?([0-9]+)'?\)/);
    const id = idMatch ? idMatch[1] : '(no-id)';
    rows.push({ id, title, date });
  });
  return rows;
}

(async () => {
  const rows = await list();
  rows.forEach(r => console.log(r.id, r.date, r.title));
})();