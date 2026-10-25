export class CalendarUtils {
    /**
     * Generates a Google Calendar event template URL.
     */
    public static generateGoogleCalendarUrl(title: string, dateStr: string, link: string, dateNote?: string): string {
        const start = this.formatDateForGoogle(dateStr);
        const end = start; // Single day event
        const details = this.description(link, dateNote);

        return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${start}/${end}&details=${encodeURIComponent(details)}`;
    }

    /**
     * Generates an .ics file content as a Data URI for Apple/Universal Calendar.
     */
    public static generateIcsDataUri(title: string, dateStr: string, link: string, dateNote?: string): string {
        const date = this.formatDateForIcs(dateStr);
        const icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PROID:-//Dongguk Notice//NONSGML v1.0//EN',
            'BEGIN:VEVENT',
            `DTSTART;VALUE=DATE:${date}`,
            `DTEND;VALUE=DATE:${date}`,
            `SUMMARY:${title}`,
            `DESCRIPTION:${this.description(link, dateNote).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')}`,
            `URL:${link}`,
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');

        return `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
    }

    private static description(link: string, dateNote?: string): string {
        return [dateNote, `공지사항 전체 내용 보기: ${link}`].filter(Boolean).join('\n\n');
    }

    /**
     * Converts "2026.01.30." to "20260130"
     */
    private static formatDateForGoogle(dateStr: string): string {
        return dateStr.replace(/\./g, '');
    }

    /**
     * Converts "2026.01.30." to "20260130"
     */
    private static formatDateForIcs(dateStr: string): string {
        return dateStr.replace(/\./g, '');
    }
}
