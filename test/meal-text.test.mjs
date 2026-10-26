import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { parseDflexMealRuns } from '../src/lib/MealTextParser.ts';

const require = createRequire(import.meta.url);
const fixtures = new URL('./fixtures/meals/weekly/text/', import.meta.url);
const runsFor = name => JSON.parse(readFileSync(new URL(`${name}-runs.json`, fixtures), 'utf8'));
const normalized = value => JSON.parse(JSON.stringify(value));
const cases = [
    {
        name: 'dflex', week: { start: '2026-10-26', end: '2026-10-30' },
        mains: [
            ['(뚝)순살감자탕', '고구마카레라이스', '(뚝)돼지고기김치찌개'],
            ['제육볶음비빔밥', '고구마카레라이스', '뚝배기불고기'],
            ['(뚝)매콤치즈불닭', '마제소바&반숙란', '(뚝)나가사키짬뽕탕'],
            ['뚝)우삼겹순두부찌개', '꼬치어묵우동', '(뚝)제육고추장볶음'],
            ['(뚝)주꾸미샤브샤브', '꼬치어묵우동', '잡채밥&자장소스'],
        ],
    },
    {
        name: 'dflex-previous', week: { start: '2026-10-19', end: '2026-10-23' },
        mains: [
            ['(뚝)우삼겹된장찌개', '함박오므라이스', '(뚝)돈가스김치나베'],
            ['(뚝)순살돼지갈비찜', '함박오므라이스', '(뚝)채선당샤브전골'],
            ['(뚝)부대찌개', '육쌈쫄면', '(뚝)순살닭볶음탕'],
            ['(뚝)매콤치즈제육볶음', '돈코츠라멘&반숙란', '양파버섯카레라이스'],
            ['(뚝)얼큰닭개장', '돈코츠라멘&반숙란', '소불고기비빔밥'],
        ],
    },
];

function assertPublishedMenus(days, fixture) {
    assert.equal(days.length, 5);
    assert.equal(days.flatMap(day => day.meals).length, 15);
    assert.deepEqual(days.map(day => day.date), Array.from({ length: 5 }, (_, offset) => new Date(Date.parse(fixture.week.start) + offset * 86_400_000).toISOString().slice(0, 10)));
    assert.deepEqual(days.map(day => day.meals.map(meal => meal.items[0])), fixture.mains);
    for (const day of days) {
        assert.deepEqual(day.meals.map(meal => meal.period), ['중식', '중식', '석식']);
        assert.deepEqual(day.meals.map(meal => meal.corner), ['일반식 · A코너', '특별식 · B코너', '']);
        assert.deepEqual(day.meals.map(meal => meal.price), ['6,500원', '7,500원', '6,500원']);
        assert.deepEqual(day.meals.map(meal => meal.hours), [['11:30~14:00'], ['11:30~14:00'], ['17:00~19:00', 'Last Order 18:30']]);
        assert.equal(day.meals.every(meal => meal.status === 'available' && meal.items.length >= 5), true);
        assert.equal(day.meals.some(meal => meal.items.some(item => /원산지|알레르기|Allergy/.test(item))), false);
    }
}

test('both observed D-flex weeks retain all five date columns, fifteen sections, prices and hours', () => {
    for (const fixture of cases) assertPublishedMenus(parseDflexMealRuns(runsFor(fixture.name), fixture.week), fixture);
});

test('Tuesday general lunch preserves the exact five published dishes without OCR substitution', () => {
    const tuesday = parseDflexMealRuns(runsFor('dflex'), cases[0].week)[1].meals[0];
    assert.deepEqual(tuesday.items, ['제육볶음비빔밥', '멸치육수떡국', '오징어핫바', '새송이버섯볶음', '배추김치']);
});

test('missing date headers, exchanged date columns, and a different source week fail closed', () => {
    const runs = runsFor('dflex');
    assert.throws(() => parseDflexMealRuns(runs.filter(run => !(run.y > 670 && run.y < 673 && run.x < 400)), cases[0].week), /date/i);
    const exchanged = runs.map(run => run.y > 670 && run.y < 673 && run.x < 600 ? { ...run, x: run.x + (run.x < 400 ? 166.83 : -166.83) } : run);
    assert.throws(() => parseDflexMealRuns(exchanged, cases[0].week), /date/i);
    assert.throws(() => parseDflexMealRuns(runs, cases[1].week), /date/i);
});

test('missing prices or opening hours cannot become plausible successful sections', () => {
    const runs = runsFor('dflex');
    for (const filtered of [
        runs.filter(run => run.text !== '7,500'),
        runs.filter(run => run.text !== '(11:30'),
        runs.filter(run => run.text !== '(17:00~19:00)'),
    ]) assert.throws(() => parseDflexMealRuns(filtered, cases[0].week), /prices|hours/i);
});

test('an oversized price cannot be accepted by matching only its final digits', () => {
    const runs = runsFor('dflex').map(run => run.text === '7,500' ? { ...run, text: '1,000,500' } : run);
    assert.throws(() => parseDflexMealRuns(runs, cases[0].week), /price/i);
});

test('a main dish moved above the inferred section cannot silently disappear', () => {
    const runs = runsFor('dflex').map(run => run.text === '제육볶음비빔밥' ? { ...run, y: 640 } : run);
    assert.throws(() => parseDflexMealRuns(runs, cases[0].week), /unassigned|section/i);
});

test('an empty daily section and missing section identity fail closed', () => {
    const runs = runsFor('dflex');
    const emptyTuesdayLunch = runs.filter(run => !(run.x + run.width / 2 > 420 && run.x + run.width / 2 < 590 && run.y < 636 && run.y > 500));
    assert.throws(() => parseDflexMealRuns(emptyTuesdayLunch, cases[0].week), /cell/i);
    assert.throws(() => parseDflexMealRuns(runs.filter(run => run.text !== 'A'), cases[0].week), /sections/i);
});

test('text crossing a date-column boundary and nonfinite coordinates fail closed', () => {
    const runs = runsFor('dflex');
    const crossing = runs.map(run => run.text === '제육볶음비빔밥' ? { ...run, x: 520, width: 180 } : run);
    assert.throws(() => parseDflexMealRuns(crossing, cases[0].week), /cross|column|cell/i);
    assert.throws(() => parseDflexMealRuns([{ ...runs[0], x: Number.NaN }, ...runs.slice(1)], cases[0].week), /Unsupported/i);
});

function weeklyTextModule({ document, media, recognize, reserve, configured = false } = {}) {
    const source = readFileSync(new URL('../src/lib/WeeklyMealText.ts', import.meta.url), 'utf8');
    const js = ts.transpileModule(source, { fileName: 'WeeklyMealText.cts', compilerOptions: { module: ts.ModuleKind.NodeNext, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const compiled = { exports: {} };
    vm.runInNewContext(js, { module: compiled, exports: compiled.exports, Buffer, URL, Uint8Array, AbortSignal, setTimeout, clearTimeout, process: { env: configured ? { GOOGLE_CLOUD_VISION_API_KEY: 'unit-test-only' } : {} }, console,
        require(name) {
            if (name === './MealTextParser') return { parseDflexMealRuns };
            if (name === './WeeklyMealSource') return { fetchWeeklyMealDocument() { if (document) return document; throw new Error('PDF fixture extraction must not request a board'); } };
            if (name === './RequestSecurity') return { fetchUniversityAttachment: media };
            if (name === './MealMedia') return { fetchMealImage: media };
            if (name === './MealVision') return { recognizeNamsanMeals: recognize };
            if (name === './MealDocumentStore') return { getMealDocumentStore: () => ({ reserveOcrRequest: reserve }) };
            return require(name);
        } }, { filename: 'src/lib/WeeklyMealText.ts', importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
    return compiled.exports;
}

test('actual official PDF files extract the same complete menus as the captured coordinate fixtures', async () => {
    const { extractDflexPdf } = weeklyTextModule();
    for (const fixture of cases) {
        const bytes = new Uint8Array(readFileSync(new URL(`${fixture.name}.pdf`, fixtures)));
        const days = normalized(await extractDflexPdf(bytes, fixture.week));
        assertPublishedMenus(days, fixture);
        assert.deepEqual(days, parseDflexMealRuns(runsFor(fixture.name), fixture.week));
    }
});

test('actual PDF extraction rejects another publication period and non-PDF bytes', async () => {
    const { extractDflexPdf } = weeklyTextModule();
    await assert.rejects(extractDflexPdf(new Uint8Array(readFileSync(new URL('dflex.pdf', fixtures))), cases[1].week));
    await assert.rejects(extractDflexPdf(new Uint8Array(Buffer.from('<html>not a menu</html>')), cases[0].week));
});

test('failed replacement media keeps the new original document without previous dishes or OCR calls', async () => {
    for (const provider of ['dflex', 'namsan']) for (const failure of ['transport', 'oversized']) {
        const origin = provider === 'dflex' ? 'https://www.dongguk.edu' : 'https://dorm.dongguk.edu';
        const board = provider === 'dflex' ? 'FOODDFLEX' : 'food';
        const document = {
            title: 'Replacement weekly menu', publishedDate: '2026-10-27', week: cases[0].week,
            sourceUrl: `${origin}/article/${board}/detail/222`,
            images: [{ url: `${origin}/replacement.png`, alt: 'Replacement menu' }],
            attachments: [{ url: `${origin}/replacement.pdf`, name: 'Replacement menu.pdf' }],
        };
        const previous = {
            ...document, title: 'Previous weekly menu', sourceUrl: `${origin}/article/${board}/detail/111`,
            days: [{ date: '2026-10-27', meals: [{ period: '중식', corner: '', status: 'available', items: ['Old dish must not survive'], price: '6,500원', hours: ['11:30~14:00'] }] }],
            text: { status: 'ready', method: provider === 'dflex' ? 'pdf-text' : 'google-vision', fingerprint: 'a'.repeat(64) },
        };
        let mediaCalls = 0;
        let ocrCalls = 0;
        let reservations = 0;
        const { fetchWeeklyMealWithText } = weeklyTextModule({
            document, configured: true,
            media: async () => {
                mediaCalls++;
                if (failure === 'transport') throw new Error('Replacement download failed');
                return new Response('too large', { headers: { 'content-length': String(4 * 1024 * 1024 + 1) } });
            },
            recognize: async () => { ocrCalls++; throw new Error('OCR must not receive failed source media'); },
            reserve: async () => { reservations++; return true; },
        });
        const result = normalized(await fetchWeeklyMealWithText(provider, '2026-10-27', previous));
        assert.equal(mediaCalls, 1);
        assert.equal(result.sourceUrl, document.sourceUrl);
        assert.equal(result.title, document.title);
        assert.deepEqual(result.images, document.images);
        assert.deepEqual(result.attachments, document.attachments);
        assert.equal(Object.hasOwn(result, 'days'), false);
        assert.equal(result.text.status, 'unavailable');
        assert.equal(result.text.reason, 'text-source-unavailable');
        assert.match(result.text.fingerprint, /^[a-f0-9]{64}$/);
        assert.notEqual(result.text.fingerprint, previous.text.fingerprint);
        assert.equal(JSON.stringify(result).includes('Old dish must not survive'), false);
        assert.equal(ocrCalls, 0);
        assert.equal(reservations, 0);
    }
});
