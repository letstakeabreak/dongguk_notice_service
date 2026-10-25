import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { themePreference, resolvedTheme, THEME_INITIALIZER, THEME_STORAGE_KEY } from '../src/lib/theme.ts';

test('theme defaults to system and explicit choices override the operating system', () => {
    for (const value of [undefined, null, '', 'unexpected']) assert.equal(themePreference(value), 'system');
    assert.equal(resolvedTheme('system', true), 'dark');
    assert.equal(resolvedTheme('system', false), 'light');
    assert.equal(resolvedTheme('light', true), 'light');
    assert.equal(resolvedTheme('dark', false), 'dark');
});

test('first-paint initialization restores the saved choice without waiting for React', () => {
    for (const [saved, systemDark, expected] of [['light', true, 'light'], ['dark', false, 'dark'], ['system', true, 'dark'], [null, false, 'light'], ['invalid', true, 'dark']]) {
        const root = { dataset: {}, style: {} };
        vm.runInNewContext(THEME_INITIALIZER, {
            localStorage: { getItem(key) { assert.equal(key, THEME_STORAGE_KEY); return saved; } },
            matchMedia: () => ({ matches: systemDark }), document: { documentElement: root },
        });
        assert.equal(root.dataset.theme, expected);
        assert.equal(root.style.colorScheme, expected);
        assert.equal(root.dataset.themePreference, themePreference(saved));
    }
});

test('unavailable browser storage still applies the system theme before paint', () => {
    const root = { dataset: {}, style: {} };
    vm.runInNewContext(THEME_INITIALIZER, {
        localStorage: { getItem() { throw new Error('Storage disabled'); } },
        matchMedia: () => ({ matches: true }), document: { documentElement: root },
    });
    assert.equal(root.dataset.themePreference, 'system');
    assert.equal(root.dataset.theme, 'dark');
});
