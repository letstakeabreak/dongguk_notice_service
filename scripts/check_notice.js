const axios = require('axios');
const cheerio = require('cheerio');

async function check(id) {
  const url = `https://www.dongguk.edu/article/GENERALNOTICES/detail/${id}`;
  try {
    const { data } = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const $ = cheerio.load(data);
    const viewFiles = $('.view_files');
    const viewCont = $('.view_cont');
    console.log('view_files length:', viewFiles.length);
    console.log('view_cont length:', viewCont.length);

    const files = [];
    $('.view_files ul li a').each((_, a) => {
      const $a = $(a);
      const href = $a.attr('href') || '';
      const text = $a.text().trim();
      files.push({ text, href });
    });

    console.log('files:', files);

    // check inline images
    const images = [];
    viewCont.find('img').each((_, img) => {
      images.push($(img).attr('src'));
    });

    console.log('images:', images.slice(0, 5));
  } catch (err) {
    console.error('fetch error:', err.message);
  }
}

const id = process.argv[2] || '26763359';
check(id);
