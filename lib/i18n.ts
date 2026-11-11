'use client';
import {createContext,useContext} from 'react';
import {curated,type Asset} from './market-catalog';
import {topicLabels,type NewsTopic} from './news-types';

// 介面語言：中文為預設，英文由右上角切換，選擇保存在瀏覽器（LANG_KEY）並反映在網址 ?lang=en。
// 介面字串直接寫在使用處：t('中文','English')。新聞內容不翻譯，英文介面預設只列英文來源。
export type Lang='zh'|'en';
export const LANG_KEY='market-scope-lang';
export const LangContext=createContext<Lang>('zh');
export function useLang(){const lang=useContext(LangContext);return {lang,en:lang==='en',t:(zh:string,en:string)=>lang==='en'?en:zh,locale:lang==='en'?'en-US':'zh-TW'}}

const topicEn:Record<NewsTopic,string>={taiwan:'Taiwan',world:'World',finance:'Finance',technology:'Tech',energy:'Energy'};
export const topicName=(t:NewsTopic,lang:Lang)=>lang==='en'?topicEn[t]:topicLabels[t];

const publisherEn:Record<string,string>={'中央通訊社':'CNA','Anue 鉅亨':'Anue','經濟日報':'Economic Daily News','自由時報':'Liberty Times','Yahoo股市':'Yahoo Stock TW','ETtoday 新聞雲':'ETtoday','MoneyDJ 理財網':'MoneyDJ','TechNews 科技新報':'TechNews','公視新聞網':'PTS News','法廣 RFI':'RFI Chinese','Google 新聞':'Google News','工商時報':'Commercial Times','臺灣證券交易所':'TWSE'};
export const publisherName=(name:string,lang:Lang)=>lang==='en'?publisherEn[name]??name:name;

const feedEn:Record<string,string>={'cna-finance':'CNA · Business & Markets','cna-world':'CNA · World','cna-tech':'CNA · Tech','cna-taiwan':'CNA · Politics','cna-china':'CNA · Cross-Strait','cna-life':'CNA · Life','cna-social':'CNA · Society','cnyes-headline':'Anue · Headlines','cnyes-tw':'Anue · Taiwan stocks','cnyes-us':'Anue · Global stocks','cnyes-future':'Anue · Futures & bonds (crawler)','cnyes-forex':'Anue · Forex (crawler)','cnyes-energy':'Anue · Energy (crawler)','technews-tech':'TechNews · Tech','technews-finance':'TechNews · Finance','pts-news':'PTS · Latest','ltn-business':'Liberty Times · Business','ltn-world':'Liberty Times · World','udn-money-stock':'Economic Daily · Stocks','udn-money-intl':'Economic Daily · World','ettoday-finance':'ETtoday · Finance','yahoo-tw-market':'Yahoo Stock TW · Market','yahoo-intl':'Yahoo Stock TW · Global','yahoo-news':'Yahoo Stock TW · Latest','moneydj':'MoneyDJ · Global markets','ithome':'iThome · News','inside':'INSIDE · Tech','rfi-zh':'RFI · Chinese','ctee-stock':'Commercial Times · Stocks','ctee-industry':'Commercial Times · Industry','digitimes':'DIGITIMES · Tech (Chinese)','twse-news':'TWSE · Announcements (Chinese, crawler)','gnews-twstock':'Google News · Taiwan stocks (Chinese)','gnews-usstock':'Google News · US stocks (Chinese)','gnews-semi':'Google News · Semiconductors (Chinese)','gnews-oil':'Google News · Crude oil (Chinese)'};
export const feedName=(id:string,name:string,lang:Lang)=>lang==='en'?feedEn[id]??name.replace('・',' · '):name;

const tagEn:Record<string,string>={'半導體':'Semiconductors','電子製造':'Electronics manufacturing','IC 設計':'IC design','電源管理':'Power management','伺服器':'Servers','金融':'Financials','航運':'Shipping','消費科技':'Consumer tech','軟體':'Software','電動車':'EVs','電商':'E-commerce','網路服務':'Internet services','社群':'Social media','台灣・市值型':'Taiwan · Market cap','台灣・高股息':'Taiwan · High dividend','台灣・債券 ETF':'Taiwan · Bond ETF','台灣・槓桿／反向':'Taiwan · Leveraged/inverse','台灣・主動式 ETF':'Taiwan · Active ETF','台灣・上市 ETF':'Taiwan · Listed ETF','台灣・上市股票':'Taiwan · Listed stock','美國・大型股':'US · Large cap','美國・科技股':'US · Tech','美國・長期債券':'US · Long-term Treasuries','台灣・連續合約':'Taiwan · Continuous','美國・連續合約':'US · Continuous','美元／桶・期貨':'USD/bbl · Futures','台幣／桶・期貨':'TWD/bbl · Futures','美國・原油 ETF':'US · Crude oil ETF','美國・能源股 ETF':'US · Energy ETF','自訂標的':'Custom'};
export const tagName=(tag:string,lang:Lang)=>lang==='en'?tagEn[tag]??tag:tag;

/** 標的顯示名稱：自選清單存的是舊物件，所以依代碼回查精選清單的英文名稱。 */
export function assetName(a:Pick<Asset,'symbol'|'name'>,lang:Lang){if(lang!=='en')return a.name;return curated.find(c=>c.symbol===a.symbol)?.en??a.name}
