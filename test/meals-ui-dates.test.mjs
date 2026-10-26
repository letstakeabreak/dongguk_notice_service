import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceWeekDates, mealDateLabel } from '../src/components/meals/dates.ts';

test('date choices cover only the official Sunday-to-Saturday source week', () => {
    assert.deepEqual(sourceWeekDates({ start: '2026-10-25', end: '2026-10-31' }), [
        '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31',
    ]);
});

test('week choices keep their real year and leap-day dates', () => {
    assert.deepEqual(sourceWeekDates({ start: '2026-12-27', end: '2027-01-02' }), [
        '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02',
    ]);
    const leapWeek = sourceWeekDates({ start: '2028-02-27', end: '2028-03-04' });
    assert.equal(leapWeek.length, 7);
    assert.equal(leapWeek[2], '2028-02-29');
});

test('published five-day and single-day menus expose only their confirmed date range', () => {
    assert.deepEqual(sourceWeekDates({ start: '2026-10-26', end: '2026-10-30' }), [
        '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30',
    ]);
    assert.deepEqual(sourceWeekDates({ start: '2026-10-26', end: '2026-10-26' }), ['2026-10-26']);
});

test('missing, invalid or unbounded source weeks do not create selectable dates', () => {
    for (const week of [null, undefined, { start: '2026-10-31', end: '2026-10-25' }, { start: '2026-10-25', end: '2026-11-07' }, { start: '2026-02-30', end: '2026-03-08' }]) {
        assert.deepEqual(sourceWeekDates(week), []);
    }
});

test('all supported UI languages label the selected Korean calendar day', () => {
    assert.equal(mealDateLabel('2026-10-26', 'en', true), 'Mon');
    assert.equal(mealDateLabel('2026-10-26', 'ko'), '10월 26일 월요일');
    for (const locale of ['ko', 'en', 'ja', 'zh-CN', 'vi']) assert.match(mealDateLabel('2026-10-26', locale), /26/);
});

test('Vietnamese week controls stay compact while their full date remains descriptive', () => {
    const dates = sourceWeekDates({ start: '2026-10-25', end: '2026-10-31' });
    assert.deepEqual(dates.map(date => mealDateLabel(date, 'vi', true)), ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
    assert.match(mealDateLabel('2026-10-26', 'vi'), /Thứ Hai/);
});
