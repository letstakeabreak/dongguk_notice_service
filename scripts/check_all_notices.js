const axios = require('axios');
const cheerio = require('cheerio');

async function fetchList() {
  const url = 'https://www.dongguk.edu/article/GENERALNOTICES/list';
  const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const $ = cheerio.load(data);
  const ids = [];
  $('.board_list ul li').each((_, el) => {
    const onclick = $(el).find('a').attr('onclick') || '';
    const m = onclick.match(/goDetail\('?([0-9]+)'?\)/);
    if (m) ids.push(m[1]);
  });
  return ids;
}

async function check(id) {
  const url = `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}`;
  try {
    const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(data);
    const viewCont = $('.view_cont');
    const boardViewCont = $('.board_view_cont');
    const main = viewCont.length ? viewCont : boardViewCont.length ? boardViewCont : null;

    let textLen = 0;
    if (main && main.length) {
      textLen = $(main).text().trim().length;
    }

    return { id, hasContent: !!main && textLen > 50, textLen, foundSelector: main ? (viewCont.length ? '.view_cont' : '.board_view_cont') : null };
  } catch (err) {
    return { id, error: err.message };
  }
}

(async () => {
  const ids = await fetchList();
  console.log('Found', ids.length, 'notices. Checking first 50...');
  const sliced = ids.slice(0, 50);
  for (const id of sliced) {
    const res = await check(id);
    if (res.error) console.log(id, 'ERROR:', res.error);
    else if (!res.hasContent) console.log(id, 'NO_CONTENT (len=', res.textLen, ', selector=', res.foundSelector, ')');
    else console.log(id, 'OK (len=', res.textLen, ', selector=', res.foundSelector, ')');
    // small delay
    await new Promise(r => setTimeout(r, 120));
  }
})();