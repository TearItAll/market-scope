import type { Metadata, Viewport } from 'next';
export const metadata:Metadata={title:'Market Scope｜新聞與市場',description:'在同一個平台閱讀台灣、國際、財經與科技新聞，查看台股、美股、ETF、期貨與石油行情，收藏文章與自選標的。',icons:{icon:'/favicon.svg'}};
export const viewport:Viewport={themeColor:'#07090d',colorScheme:'dark'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="zh-Hant"><head><link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;700&display=swap"/></head><body>{children}</body></html>}
