import "./globals.css";

export const metadata = {
  title: "직구안전 체크 | 해외직구 안전정보 분석",
  description: "해외직구 생활화학제품과 식품용 기구·용기·포장재의 광고 및 안전정보를 확인합니다."
};

export default function RootLayout({ children }) {
  return <html lang="ko"><body>{children}</body></html>;
}
