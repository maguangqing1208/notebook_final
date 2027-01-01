const input=document.querySelector('#origin'),status=document.querySelector('#status');
chrome.storage.local.get('origin').then(x=>input.value=x.origin||'');
document.querySelector('form').onsubmit=async e=>{e.preventDefault();try{const u=new URL(input.value);if(u.protocol!=='https:'||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('Use your HTTPS site origin');await chrome.storage.local.set({origin:u.origin});status.textContent='Saved';}catch(e){status.textContent=e.message;}};
