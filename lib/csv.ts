// 在瀏覽器產生 CSV 並下載（只使用畫面上已有的資料，不呼叫任何 API）。
// 加 BOM 讓 Excel 正確顯示中文；欄位含逗號、引號或換行時加引號。
export function toCsv(rows:(string|number|null|undefined)[][]):string{
 return rows.map(r=>r.map(v=>{const s=v==null?'':String(v);return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}).join(',')).join('\r\n');
}
export function downloadCsv(filename:string,rows:(string|number|null|undefined)[][]){
 const url=URL.createObjectURL(new Blob(['﻿'+toCsv(rows)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
