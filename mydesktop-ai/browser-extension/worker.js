chrome.runtime.onInstalled.addListener(()=>chrome.contextMenus.removeAll(()=>{
 chrome.contextMenus.create({id:'clip',title:'Save selection to MyDesktop',contexts:['selection']});
 chrome.contextMenus.create({id:'agent',title:'Register Bot / Agent in MyDesktop',contexts:['page','link']});
}));
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage());
chrome.contextMenus.onClicked.addListener(async(info,tab)=>{
 const {origin}=await chrome.storage.local.get('origin');
 if(!origin){chrome.runtime.openOptionsPage();return;}
 const source=info.linkUrl||info.pageUrl||tab?.url||'';let u;
 try{u=new URL(source);if(!['http:','https:'].includes(u.protocol))return;}catch{return;}
 const payload=info.menuItemId==='clip'?{title:(tab?.title||u.hostname).slice(0,200),body:(info.selectionText||'').slice(0,12000),source_url:source.slice(0,2048)}:{name:(tab?.title||u.hostname).slice(0,120),source_url:source.slice(0,2048),source_platform:u.hostname};
 chrome.tabs.create({url:origin+'/#md'+info.menuItemId+'='+encodeURIComponent(JSON.stringify(payload))});
});
