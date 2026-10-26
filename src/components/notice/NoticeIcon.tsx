import Image from "next/image";

export type NoticeIconName = "refresh" | "bell" | "globe" | "chevron" | "file" | "download" | "calendar" | "external" | "back" | "sun" | "moon" | "system" | "check" | "close" | "utensils" | "attachment" | "info" | "warning";

export function NoticeIcon({ name, size: requestedSize }: { name: NoticeIconName; size?: number }) {
  const size = requestedSize ?? (name === "chevron" ? 12 : 20);
  const image = `url("/renewal/controls/${name}.svg")`;
  return <span className="notice-icon" style={{ width: size, height: size, maskImage: image, WebkitMaskImage: image }} aria-hidden="true" />;
}

export function UniversitySymbol() {
  return (
    <span className="university-symbol" aria-hidden="true">
      <span className="university-art university-art-desktop"><Image src="/renewal/university.svg" alt="" width={32} height={29.8898} style={{ height: "auto" }} /></span>
      <span className="university-art university-art-mobile"><Image src="/renewal/university-mobile.svg" alt="" width={26} height={24.2855} style={{ height: "auto" }} /></span>
    </span>
  );
}
