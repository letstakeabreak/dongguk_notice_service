import sanitizeHtml from 'sanitize-html';

// Notices are third-party input, even when fetched from the university website.
export function sanitizeNoticeHtml(value: string): string {
    return sanitizeHtml(value, {
        allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'],
        allowedAttributes: {
            a: ['href', 'name', 'target', 'rel'],
            img: ['src', 'alt', 'width', 'height'],
            td: ['colspan', 'rowspan'],
            th: ['colspan', 'rowspan'],
        },
        allowedSchemes: ['https', 'http', 'mailto'],
        allowedSchemesByTag: { img: ['https', 'http'] },
        allowProtocolRelative: false,
        transformTags: {
            a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
        },
    });
}
