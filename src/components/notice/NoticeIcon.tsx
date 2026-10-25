import Image from "next/image";

export type NoticeIconName = "refresh" | "bell" | "globe" | "chevron" | "file" | "download" | "calendar" | "external" | "back";

export function NoticeIcon({ name }: { name: NoticeIconName }) {
  const size = name === "chevron" ? 12 : 20;
  return <span className="notice-icon" style={{ width: size, height: size }} aria-hidden="true">
    <Image className="notice-icon-light" src={`/renewal/${name}.svg`} alt="" width={size} height={size} />
    <Image className="notice-icon-dark" src={`/renewal/dark/${name}.svg`} alt="" width={size} height={size} />
  </span>;
}

export function UniversitySymbol() {
  return (
    <span className="university-symbol" aria-hidden="true">
      <span className="university-art university-art-desktop"><Image src="/renewal/university.svg" alt="" width={32} height={29.8898} style={{ height: "auto" }} /></span>
      <span className="university-art university-art-mobile"><Image src="/renewal/university-mobile.svg" alt="" width={26} height={24.2855} style={{ height: "auto" }} /></span>
    </span>
  );
}
