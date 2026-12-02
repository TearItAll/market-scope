# Market Scope｜新聞與市場

私人新聞與市場閱讀平台，沿用既有 Site 身分與使用者瀏覽器中的市場自選資料。

## 使用功能

- 今日總覽、新聞中心、市場看板與稍後閱讀。
- 五家媒體、17 個直接 RSS／Atom 頻道：中央通訊社（產經證券、國際、科技、政治、兩岸、生活、社會）、Anue 鉅亨（頭條、台股、美股／國際股市）、TechNews（科技、財經）、公視即時、BBC（Business、Technology、World、Science & Environment）。
- 分類、關鍵字、語言、來源篩選，按發布時間排序；閱讀來源摘要及原文連結。
- 收藏新聞；公司／能源關鍵字可連至相關市場標的，也可從標的查找新聞。
- 台灣上市證券：證交所每日收盤資料與日成交歷史。國際市場：TradingView 授權內嵌圖表。
- 資料交易日期、新聞發布時間與資料取得時間分開顯示。連線失敗時保留真實快照，明示狀態。
- 自選清單和新聞收藏保存在瀏覽器，跨裝置不會同步。

## 資料處理

RSS／Atom 僅用來源提供的標題、摘要與原文 URL，不擷取全文。來源標示可點回原文。保留中央社提供的發稿訊頭。文章以 URL 合併去重並合併分類，來源與發布時間保留。相關標的與能源分類以透明的關鍵字規則對應，不推論市場影響。

來源採白名單、八秒半時限與五分鐘快取；每批最多六個來源，前端分三批平行取得，完成一批即合併呈現，各來源獨立失敗。來源失敗保留舊快照並標記 stale，失敗嘗試不會推進資料取得時間。每頻道最多讀取75筆，網址去重，保留跨頻道分類與標的標記。原生支援 RSS item 與 Atom entry、alternate links、published/updated 時戳。API 不接受任意外部 URL。XML 拒絕 DTD、entity declarations 與過大內容；來源文字以 React 文字節點呈現。

## 驗證

- `node node_modules/typescript/bin/tsc --noEmit`
- `node --experimental-strip-types tests/news.mjs`
- `node --experimental-strip-types tests/market-data.mjs`
- Sites 官方建置流程。

作者環境已直接取得17 個 RSS／Atom 頻道、證交所收盤及歷史資料；快照來自實際回應。預覽管理器雖回報運作中，雲端瀏覽器連線遭拒且預覽 URL 請求逾時，因此瀏覽器互動與外觀 QA 尚未完成。外部來源仍可能在部署環境拒絕或限制連線；失敗時會保留並標示已保存的資料。即時行情依交易所授權與 TradingView 支援程度；台灣收盤資訊不是盤中行情。

## 市場頁改版（2026-10-25）

市場頁共用新版排版、易讀字級、行情資料表、名稱／追蹤指數搜尋與排序。台股增加證交所加權指數、取樣範圍的漲跌家數、參考價、成交量／值、本益比、股價淨值比及來源殖利率，各欄位保留來源日期。

台股與台灣 ETF 的歷史圖支援月／季／半年／12個月、日／週／月 K 線、收盤折線、成交量、MA5／MA20、縮放、游標讀值與 CSV。歷史資料以每批最多六個官方月資料端點讀取，12個月分兩批，提供個別月份缺漏狀態。每月結果按代碼、月份快取並合併相同在途請求。週月 OHLC 以已取得交易日彙整，缺少量／高低價不補成假數值；當期與範圍邊界可能不完整。區間以所選月份月初起算；股價未還原除權息與分割，區間變化不是含配息總報酬。

ETF 接入273筆證交所基金基本資料及 e添富公開基金頁、淨值／折溢價資料。顯示基金類型、追蹤指數、管理機構、上市日期、資產規模、來源公布淨值／折溢價與近期配息發放紀錄。折溢價採來源同日直接公布數值，不將不同日期的收盤價與淨值自行相除。基金加掛外幣的類型標示為原幣，不假設全部為台幣。最多3檔並排比較，欄位各自註明日期、幣別與缺漏；比較選擇隨自選清單保存在瀏覽器。

美國 ETF 產品範圍與發行商連至官方產品頁，動態淨值／規模／配息未取得時直接提示查官方，不混用台灣資料。基金費用與持股仍以官方資料為準。既有國際 TradingView 圖表保留。市場頁改為按需載入，新聞首頁只帶入四檔精選收盤快照，減少首次載入。

新增驗證：`node --experimental-strip-types tests/market-financials.mjs`。另以服務端 React render 對台股、台灣 ETF、美國 ETF、期貨做頁面結構檢查，確認重要資料與原生 SVG 圖表能產生，無 NaN；此檢查不替代瀏覽器視覺及互動實測。首次資料快照包含六個台灣標的、三個月份的真實 OHLC 及五個 ETF 官方補充資料。

## 台灣期貨改用期交所資料（2026-10-27）

TradingView 不允許內嵌 TAIFEX 商品，台指期貨、小型台指期貨與台灣布蘭特原油期貨因此改用期交所每日行情（`futDataDown` CSV），以既有的自繪 K 線圖呈現（月／季／半年／12個月、日／週／月 K、MA5／MA20、成交量（口）、CSV、區間統計）。`/api/futures-history` 只接受 TX、MTX、BRF，期交所單次查詢最多一個月，因此按月查詢、按商品與月份快取並合併相同在途請求；當月快取十分鐘，過去月份六小時。

每個交易日只取「一般」交易時段（以 Big5 位元組比對，Workers 不需解碼 Big5）最近到期的月契約，排除盤後時段、週契約與價差。換月時價格會跳到下一個契約，未做價差調整；收盤價是最後成交價，不是結算價。期交所回傳 HTML 錯誤頁或逾時時，該月份視為缺漏，全部失敗時回傳 502，前端保留 `lib/futures-histories.json` 快照（2026-08-03 至 2026-10-22）並標示。這些商品也從底部 TradingView 行情總覽移除，避免再出現無法內嵌的空白格。

驗證：`node --experimental-strip-types tests/futures.mjs`（使用真實期交所 CSV 擷取的 fixture）。

## TradingView 內嵌實測與國際期貨代替圖表（2026-10-27）

直接開啟 TradingView 圖表小工具頁，逐一確認每個精選商品是否出現「此商品僅在TradingView上可用」，並以截圖確認可用商品確實畫出 K 線。美股 8 檔、美國 ETF 4 檔、USO、XLE 皆可內嵌。CME／ICE 期貨 6 檔（ES1!、NQ1!、YM1!、GC1!、CL1!、BRN1!）不可內嵌。

這 6 檔保留原期貨標的（自選、「開啟完整圖表」仍指向期貨），內嵌圖表與底部行情總覽改用 `lib/market-catalog.ts` 的 `chartProxies`：OANDA:SPX500USD、OANDA:NAS100USD、OANDA:US30USD、OANDA:XAUUSD、TVC:USOIL、TVC:UKOIL，同樣實測可內嵌。頁面明示代替標的名稱，以及與期貨的基差、交易時段、換月差異。CME／ICE 官方行情需付費授權，未改為自繪圖表。

## 共用快取與排程更新（2026-10-27）

- Cloudflare KV（綁定 `CACHE`，namespace `market-scope-cache`）存放排程更新的新聞與行情，`lib/shared-cache.ts` 讀寫。只有排程會寫入，一般請求只讀，避免用完 KV 免費方案每日 1,000 次寫入。
- 排程每 10 分鐘執行一次（`vite.config.ts` 的 `triggers.crons`，入口 `build/sites-worker.ts` 的 `scheduled`，邏輯在 `lib/refresh.ts`）。Workers 免費方案每次執行最多 50 個對外請求，所以工作依「第幾個 10 分鐘」輪流：
  - 新聞：7 個批次，每個批次每 30 分鐘更新一次。
  - 國際報價：每 20 分鐘。
  - 台股收盤：每 30 分鐘。
  - 市場總覽與國際一年日線：每小時。
  - 每次執行 12–38 個請求，每日約 500 次寫入。
- 新聞批次合併時，本次失敗的來源保留舊文章並標示 stale。
- API 讀取順序：
  - 記憶體快取（部分路由）。
  - 新鮮的共用快取：新聞 35 分鐘、台股 40 分鐘、國際報價 25 分鐘、總覽與日線 70 分鐘。
  - 即時讀取。
  - 即時失敗時，使用任何時間的共用快取。
  - 回應標頭 `X-Market-Cache` 標示資料來自哪一層。
- 測試：`node tests/shared-cache.mjs`（假 KV 與假 fetch）。`tests/helpers/load.mjs` 是共用的 TypeScript 測試載入器。
- 版本控管：本機 Git 倉庫（`main` 為基準）。

## 介面改版、統一市場介面與新聞擴充（2026-10-27）

- **介面**：重寫為單一設計系統（`app/globals.css`），深色交易終端風格、Inter／Noto Sans TC、紅漲綠跌。原 `news.css`、`market-dashboard.css`、`taiwan-chart.tsx` 已移除；首頁、新聞中心、市場看板、ETF 面板、對話框全部改用新元件。瀏覽器保存格式（`market-scope-v1`、`market-scope-news-v1`、`market-scope-news-cache`）不變。
- **統一市場介面**：所有市場同一版型（左側標的清單、右側價格標頭、統計格、平台圖表）。美股、美國 ETF、國際期貨、原油改用 Yahoo Finance 日線（`lib/global-data.ts`、`/api/global-history`、`/api/global-quotes`；非官方端點，可能延遲），期貨為連續近月合約（ES=F、NQ=F、YM=F、GC=F、CL=F、BZ=F）。可切換 TradingView 圖表；Yahoo 失敗時使用 `lib/global-histories.json`、`lib/global-quotes-seed.json` 快照。圖表元件為 `components/price-chart.tsx`（twse／taifex／yahoo 三種來源）。
- **新聞**：17 → 41 個頻道、18 家媒體。新增自由時報、經濟日報、ETtoday、Yahoo股市、MoneyDJ、iThome、INSIDE、RFI、CNBC、MarketWatch、NYT、Guardian 等 RSS；鉅亨公開新聞列表 API 爬蟲（期貨、外匯、能源，只取標題、摘要、時間）；Google 新聞主題搜尋（台股、美股、半導體、原油），媒體名取自 `<source>`，與直接來源同標題時保留直接來源（`dropAggregatorDuplicates`）。工商時報回應 403，依網站意願不抓取；DW 只有簡體中文，未納入。支援 RSS 1.0（RDF）與 `dc:date`。
- **開發注意**：`assets.run_worker_first` 只在 `vite build` 設定，開發伺服器設定會讓 Vite 的 CSS 請求 404。`globals.css` 由 `app/page.tsx` 匯入。

## Cloudflare Workers 部署與密碼保護（2026-10-27）

正式網址：https://market-scope.<帳號子網域>.workers.dev（使用者自己的 Cloudflare 帳號，Worker 名稱 `market-scope`）。與原 ChatGPT Sites 網站互相獨立。

- 部署：`node scripts/run-framework.mjs build`，再執行 `node node_modules/wrangler/bin/wrangler.js deploy --config dist/server/wrangler.json --name market-scope`。
- 私人存取：`build/sites-worker.ts` 以 HTTP Basic 驗證保護所有頁面、API 與靜態檔。帳號不限，密碼比對 Cloudflare secret `SITE_PASSWORD`（`wrangler secret put SITE_PASSWORD --name market-scope`），程式碼中沒有密碼。正式環境未設定密碼時回 503，避免意外公開。本機 `pnpm dev` 不檢查密碼。
- `vite.config.ts` 設 `assets.run_worker_first`，靜態檔也先經過密碼檢查。通過驗證的回應，`public` 快取標頭一律改成 `private`，避免 CDN 快取後提供給沒有密碼的請求。
- 未使用 Cloudflare Access：需要 Zero Trust 方案並綁定付款方式。
- 已知：設定密碼前曾短暫公開，CDN 可能仍保留當時的雜湊靜態檔（例如 `market-dashboard-DBAChHTz.js`，內容是程式碼與公開新聞／行情快照，不含個人資料）。workers.dev 無法手動清除快取，檔案內容變更後檔名會換新。

使用者自行新增的商品仍可能不支援內嵌；小工具在跨網域 iframe 內顯示錯誤，網站無法偵測，只能保留「開啟完整圖表」入口與說明。

## 中英文介面切換（2026-11-11）

- 右上角「EN／中文」按鈕切換介面語言；選擇保存在瀏覽器（`market-scope-lang`），英文時網址帶 `?lang=en`，可直接分享英文版連結。
- 介面字串寫在使用處：`t('中文','English')`（`lib/i18n.ts` 的 `useLang`）。分類、媒體、頻道、標籤與精選標的的英文名稱也在 `lib/i18n.ts` 與 `lib/market-catalog.ts`（`en` 欄位）。
- 新聞內容不翻譯。英文介面預設只列英文來源，可在總覽或新聞中心切到「All／Chinese」。分類與媒體的篇數依目前語言篩選計算。
- 為了英文版也有台灣與能源新聞，新增 4 個英文來源：Focus Taiwan（中央社英文）、Google News 英文搜尋（Taiwan stocks、Semiconductors、Oil）。共 45 個頻道、8 批，排程每次執行的請求數仍在 50 以內。
- 未加入 Taipei Times：RSS 只給紙本日期（當天 08:00），整批新聞會被當成同一時間甚至未來時間排在最前面。
- 仍是中文的部分：證交所來源的個股與 ETF 名稱、基金基本資料（類別、追蹤指數、經理人），以及中文新聞本身。

## 新增新聞來源與證交所公告爬蟲（2026-11-11）

- 新增 8 個頻道，共 53 個、9 批：工商時報（證券、產業）、DIGITIMES、證交所最新公告（中、英文）、Investing.com、Seeking Alpha、聯準會新聞稿。排程每次執行最多約 40 個對外請求；KV 每天約 600 次寫入（免費額度 1,000）。
- 證交所公告（`kind:'twse'`）：讀 `twse.com.tw/rwd/{zh,en}/news/newsList` JSON 前 30 筆，只取標題與日期，連結指回證交所公告頁；robots.txt 允許。日期只到日，時間取自公告 id（Hibernate uuid.hex 第 17–28 個字元是建立時間毫秒），落在公告日附近才採用，否則用當天 00:00（台北）。
- `Feed.tz`：來源時間沒有時區時採用的時差。工商時報是台北時間（`+08:00`），Investing.com 是 UTC；未設定時當作 UTC（與 Workers 原本行為相同）。
- 測過但未加入：天下雜誌 RSS 停在 2021 年；Nikkei Asia RSS 沒有時間；Reuters、AP、SEC 擋程式存取；Bloomberg、WSJ 有付費牆。PTT 股票板是論壇，沒有放進新聞。
- Seeking Alpha 的 RSS 限個人、非商業使用；網站公開或商業化前要重新確認。

## 介面改版：深藍儀表板（2026-11-12）

只改介面，資料抓取與 API 都沒動。

- 配色：深海軍藍漸層背景（#0b1230 → #13205a）加光暈；卡片半透明（毛玻璃）、圓角 16px、1px 白色細邊框；主色 #4f7cff。漲跌改成**綠漲紅跌**（原本是台灣慣例紅漲綠跌），改 `--up`／`--down` 兩個變數即可換回。
- 左側圖示欄 `components/side-nav.tsx`：選取指示器是 GSAP 膠囊，切換時前緣 0.36 秒 power3.out、後緣 0.55 秒 power3.inOut（先伸長再跟上）。頁面剛載入、版面改變或系統設定「減少動態」時直接定位。手機（≤ 820px）改成底部分頁列。
- 頂欄 `components/top-bar.tsx`：路徑導覽、新聞搜尋（⌘K／Ctrl+K 聚焦，送出後到新聞中心）、資料狀態燈號（點開來源狀態）、語言切換。資料是每日收盤與新聞批次更新，燈號寫「已更新」不寫 Live。
- 頁首加「匯出」：總覽、新聞、收藏匯出目前篩選的新聞，市場頁匯出目前清單的報價，都在瀏覽器產生 CSV（`lib/csv.ts`），不呼叫 API。
- 市場頁：自選改成卡片，附漲跌膠囊（↑ 2.24%）與當日區間條（最低 → 最高，圓點是收盤，用現有的開高低收計算）；圖表區間改成 1M／3M／6M／1Y 膠囊；開盤、最高、本益比等指標移到圖表下方，改成大數字。
- 沒做的：SEC 文件卡與 AI 洞察卡需要新的資料來源（EDGAR、AI 模型），不在這次「只改介面」的範圍；市值、營收成長目前沒有資料；1D 需要盤中資料。通知與頭像因為沒有帳號系統先不放。
- GSAP 用 3.15.0（3.15.1 發布未滿兩週）。

## 授權

程式碼以 [MIT 授權](LICENSE) 釋出。

- 第三方檔案保留各自的授權：`build/sites-vite-plugin.ts`（見 `build/sites-vite-plugin.LICENSE`，MIT）、`vendor/shadcn-tailwind-4.13.0.css`（見 `vendor/shadcn-tailwind-4.13.0.LICENSE.md`，MIT）。
- 新聞標題、摘要與行情資料屬於各來源（媒體、證交所、期交所、Yahoo Finance 等），不在 MIT 授權範圍內；`lib/` 裡的快照檔只是方便離線顯示。使用這些資料請遵守各來源的條款，例如 Seeking Alpha 的 RSS 限個人、非商業使用。
