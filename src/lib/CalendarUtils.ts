export class CalendarUtils {
    /**
     * Generates a Google Calendar event template URL.
     */
    public static generateGoogleCalendarUrl(title: string, dateStr: string, link: string): string {
        const start = this.formatDateForGoogle(dateStr);
        const end = start; // Single day event
        const details = `공지사항 전체 내용 보기: ${link}`;

        return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${start}/${end}&details=${encodeURIComponent(details)}`;
    }

    /**
     * Generates an .ics file content as a Data URI for Apple/Universal Calendar.
     */
    public static generateIcsDataUri(title: string, dateStr: string, link: string): string {
        const date = this.formatDateForIcs(dateStr);
        const icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PROID:-//Dongguk Notice//NONSGML v1.0//EN',
            'BEGIN:VEVENT',
            `DTSTART;VALUE=DATE:${date}`,
            `DTEND;VALUE=DATE:${date}`,
            `SUMMARY:${title}`,
            `DESCRIPTION:공지사항 전체 내용 보기: ${link}`,
            `URL:${link}`,
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');

        return `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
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
