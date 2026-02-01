const axios = require('axios');
const cheerio = require('cheerio');
const id = process.argv[2] || '26763360';

async function run() {
  const url = `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}`;
  const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const $ = cheerio.load(data);
  const content = $('.view_cont');
  if (!content.length) {
    console.log('NO .view_cont found.');
    return;
  }
  console.log('TEXT LENGTH:', content.text().trim().length);
  const html = content.html();
  console.log('--- HTML SNIPPET (first 1000 chars) ---');
  console.log(html ? html.slice(0, 1000) : '(empty)');
  console.log('--- ELEMENTS SUMMARY ---');
  console.log('img count:', content.find('img').length);
  console.log('a count:', content.find('a').length);
}

run().catch((e) => { console.error(e.message); process.exit(1); });