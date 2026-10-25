import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CalendarUtils } from '../src/lib/CalendarUtils.ts';
import { locales, messages } from '../src/lib/i18n.ts';

test('calendar exports disclose the publication-date default in every UI language', () => {
    const link = 'https://www.dongguk.edu/article/GENERALNOTICES/detail/123';
    for (const locale of locales) {
        const note = messages[locale].calendarDateNote;
        const google = new URL(CalendarUtils.generateGoogleCalendarUrl('11월 1일 행사 안내', '2026.10.22.', link, note));
        assert.equal(google.searchParams.get('dates'), '20261022/20261022', 'the title is not interpreted as an extracted event date');
        assert.ok(google.searchParams.get('details').includes(note));
        assert.ok(google.searchParams.get('details').includes(link));
        const ics = decodeURIComponent(CalendarUtils.generateIcsDataUri('11월 1일 행사 안내', '2026.10.22.', link, note).split(',')[1]);
        assert.ok(ics.includes('DTSTART;VALUE=DATE:20261022'));
        assert.ok(ics.includes(`DESCRIPTION:${note}\\n\\n`));
        assert.ok(ics.includes(`URL:${link}`));
    }
});
