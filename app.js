const $=s=>document.querySelector(s);let currentSite=null;let sites=[];let availableModels=[];let selectedModels=[];
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function slugify(s){return s.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)}
function buildPreview(prompt){const safe=escapeHtml(prompt);const title=(prompt.match(/(?:called|named|title[: ]+)[“"]?([^”.,"\n]+)/i)||[])[1]||'Your new website';return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font-family:Arial,sans-serif;margin:0;color:#17243b;background:#f5f8fc}header{background:#12345a;color:white;padding:25px 7%;font-weight:bold}main{max-width:760px;margin:55px auto;padding:32px;background:white;border-radius:16px;box-shadow:0 4px 24px #13294b12}h1{color:#12345a;font-size:30px}p{line-height:1.7;color:#526174}.tag{color:#1a73e8;font-size:12px;letter-spacing:2px;font-weight:bold}</style></head><body><header>MadPort · Website Preview</header><main><div class="tag">YOUR NEW WEBSITE</div><h1>'+escapeHtml(title)+'</h1><p>'+safe+'</p><p>This is a generated starter preview. You can refine the prompt and regenerate before publishing.</p></main></body></html>'}

const aiPicker=document.createElement('div');
aiPicker.className='ai-model-picker';
aiPicker.innerHTML='<div class="ai-picker-head"><strong>Choose AI models</strong><span id="ai-model-count">Loading live catalogue…</span></div><input id="ai-model-search" type="search" placeholder="Search AI models and providers" aria-label="Search AI models"><div class="ai-picker-actions"><button id="ai-select-all" class="outline" type="button">Select all</button><button id="ai-clear-all" class="outline" type="button">Clear</button></div><div id="ai-model-list" class="ai-model-list"><p class="hint">Loading available models…</p></div><p class="hint">All catalogue entries can be selected, but discovery does not guarantee inference access. Selected models are fallback choices, not parallel requests. MadPort stops after the first successful result; provider usage may have costs.</p>';
$('#prompt').parentElement.insertBefore(aiPicker,$('#prompt'));
const metaLinks=document.createElement('aside');
metaLinks.className='meta-provider-shortcuts';
metaLinks.style.cssText='margin:12px 0 18px;padding:14px;border:1px solid #dbe4f0;border-radius:14px;background:#f8fbff;color:#24344d';
metaLinks.innerHTML='<strong style="display:block;margin-bottom:6px">Meta AI and Meta Muse</strong><p style="margin:0 0 10px;font-size:13px;color:#5b687b">Official Meta destinations. These open separately and are not connected to MadPort website generation.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a href="https://www.meta.ai/" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:9px 13px;border-radius:9px;background:#1769e0;color:#fff;text-decoration:none;font-weight:600">Open Meta AI</a><a href="https://dev.meta.ai/docs/models" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:9px 13px;border-radius:9px;border:1px solid #cbd6e5;color:#24344d;text-decoration:none;font-weight:600">Explore Meta Muse models</a></div>';
$('#prompt').parentElement.insertBefore(metaLinks,$('#prompt'));
function renderAiModels(){
 const q=$('#ai-model-search').value.trim().toLowerCase();
 const shown=availableModels.filter(m=>(m.name+' '+m.id+' '+(m.outputModalities||[]).join(' ')+' '+(m.provider||'')).toLowerCase().includes(q)).slice(0,150);
 $('#ai-model-list').innerHTML=shown.length?shown.map(m=>{const enabled=!!m.generationReady;const status=enabled?'Provider reports generation access':'Not verified · MadPort will try this model when selected';return '<label class="ai-model-option'+(enabled?'':' ai-model-unavailable')+'"><input type="checkbox" data-ai-model="'+escapeHtml(m.id)+'" '+(selectedModels.includes(m.id)?'checked':'')+'><span><strong>'+escapeHtml(m.name)+'</strong><small>'+escapeHtml(m.provider||'AI model')+' · '+escapeHtml(m.id)+' · '+status+'</small></span></label>'}).join(''):'<p class="hint">No matching models.</p>';
 const ready=availableModels.filter(m=>m.generationReady).length;
 $('#ai-model-count').textContent=selectedModels.length+' selected · '+availableModels.length+' catalogue entries ('+ready+' provider-reported ready)';
}
async function loadAiModels(){
 try{const r=await fetch('/api/models');const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load AI models.');
 availableModels=Array.isArray(d.models)?d.models:[];if(!selectedModels.length&&availableModels.length)selectedModels=[(availableModels.find(m=>m.generationReady)||availableModels[0]).id];renderAiModels();
 const catalog=$('#ai-catalog-count');if(catalog)catalog.textContent=availableModels.length+' AI models listed · '+availableModels.filter(m=>m.generationReady).length+' ready for generation';
 }catch(e){$('#ai-model-count').textContent='Model catalogue unavailable';$('#ai-model-list').innerHTML='<p class="hint">'+escapeHtml(e.message)+'</p>'}
}
$('#ai-model-search').addEventListener('input',renderAiModels);
$('#ai-model-list').addEventListener('change',e=>{const input=e.target.closest('input[data-ai-model]');if(!input)return;if(input.checked){if(!selectedModels.includes(input.dataset.aiModel))selectedModels.push(input.dataset.aiModel)}else selectedModels=selectedModels.filter(id=>id!==input.dataset.aiModel);renderAiModels()});
$('#ai-select-all').addEventListener('click',()=>{selectedModels=availableModels.map(m=>m.id);renderAiModels()});
$('#ai-clear-all').addEventListener('click',()=>{selectedModels=[];renderAiModels()});
loadAiModels();

$('#generate-btn').addEventListener('click',async()=>{
 const prompt=$('#prompt').value.trim();
 if(!selectedModels.length){$('#preview-state').textContent='Select at least one AI model first.';return}
 if(!prompt){$('#prompt').focus();return}
 const button=$('#generate-btn');
 button.disabled=true;button.textContent='Creating with AI…';
 $('#preview-state').textContent='Generating your website…';
 $('#done-btn').disabled=true;$('#publish-panel').hidden=true;
 try{
  const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt,models:selectedModels})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Website generation failed.');
  currentSite={prompt,html:data.html};
  $('#preview-frame').srcdoc=currentSite.html;
  $('#preview-state').textContent='AI preview ready';
  $('#done-btn').disabled=false;
 }catch(error){
  $('#preview-state').textContent='Generation failed: '+error.message;
  $('#publish-message').textContent=error.message;
 }finally{
  button.disabled=false;button.textContent='Generate website preview';
 }
});
$('#done-btn').addEventListener('click',()=>{if(!currentSite)return;$('#publish-panel').hidden=false;$('#site-name').value=slugify((currentSite.prompt.match(/Mad Airport/i)?'mad-airport-rules':'my-website'));updateUrl();$('#publish-panel').scrollIntoView({behavior:'smooth',block:'center'})});
function updateUrl(){const slug=slugify($('#site-name').value)||'your-website';$('#url-preview').textContent=location.host+'/'+slug}
$('#site-name').addEventListener('input',updateUrl);
$('#publish-btn').addEventListener('click',async()=>{if(!currentSite)return;const slug=slugify($('#site-name').value);if(!slug){$('#publish-message').textContent='Please enter a valid website name.';return}const btn=$('#publish-btn');btn.disabled=true;$('#publish-message').textContent='Publishing…';try{const r=await fetch('/api/sites',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,title:slug==='mad-airport-rules'?'OUR DISCORD SERVER RULES.':slug.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),prompt:currentSite.prompt,html:currentSite.html})});const data=await r.json();if(!r.ok)throw new Error(data.error||'Publishing failed');$('#publish-message').textContent='Published: '+location.origin+'/'+slug;$('#publish-panel').hidden=true;await loadSites()}catch(e){$('#publish-message').textContent=e.message==='Site publishing is not configured yet.'?'Cloudflare KV is not connected yet. Follow the README setup instructions to enable publishing.':e.message}finally{btn.disabled=false}});
async function loadSites(){const host=$('#site-list');try{const r=await fetch('/api/sites');if(!r.ok)throw new Error();const d=await r.json();sites=d.sites||[];if(!sites.length){host.innerHTML='<div class="empty-state">No published websites yet. Create your first one above.</div>';return}const featured={slug:'our-discord-server-rules',title:'OUR DISCORD SERVER RULES.'};const all=[featured,...sites.filter(s=>s.slug!==featured.slug)];host.innerHTML=all.map(s=>'<article class="site-card"><h3>'+escapeHtml(s.title)+'</h3><a href="/'+encodeURIComponent(s.slug)+'" target="_blank" rel="noopener">'+location.host+'/'+escapeHtml(s.slug)+'</a><div class="meta"><span class="status">Published</span><small class="muted">Website</small></div></article>').join('')}catch{host.innerHTML='<div class="empty-state">Dashboard is ready. Connect the Cloudflare KV namespace to load and publish sites.</div>'}}
$('#refresh-btn').addEventListener('click',loadSites);
$('#search-form').addEventListener('submit',e=>{e.preventDefault();const q=$('#search-input').value.trim();const out=$('#search-results');if(!q)return;if(/^https?:\/\//i.test(q)){try{const u=new URL(q);if(!['http:','https:'].includes(u.protocol))throw 0;window.open(u.href,'_blank','noopener,noreferrer');out.textContent='Opened '+u.hostname}catch{out.textContent='Enter a valid http or https website address.'}return}const found=sites.filter(s=>(s.title+' '+s.slug).toLowerCase().includes(q.toLowerCase()));out.innerHTML=found.length?found.map(s=>'<p><a href="/'+encodeURIComponent(s.slug)+'">'+escapeHtml(s.title)+'</a></p>').join(''):'No matching MadPort websites found. Public internet-wide search needs a search provider/API.'});
document.querySelectorAll('.prompt-tool').forEach(b=>b.addEventListener('click',()=>{const p=$('#prompt');p.value='Create a '+b.dataset.platform+' bot or webhook. I want it to: ';p.focus();$('#create').scrollIntoView({behavior:'smooth'})}));
// MadPort saved command system. Only command names and prompts are stored locally; credentials are never persisted.
const COMMAND_STORAGE_KEY='madport.savedCommands.v1';
function readCommands(){try{const value=JSON.parse(localStorage.getItem(COMMAND_STORAGE_KEY)||'[]');return Array.isArray(value)?value.filter(c=>c&&['webhook','bot'].includes(c.kind)&&typeof c.id==='string'&&typeof c.name==='string'&&typeof c.prompt==='string'):[]}catch{return []}}
let savedCommands=readCommands();
function persistCommands(){try{localStorage.setItem(COMMAND_STORAGE_KEY,JSON.stringify(savedCommands))}catch{}}
function renderCommands(){
 const host=$('#saved-command-list');
 if(!savedCommands.length){host.innerHTML='<div class="empty-state">No commands yet. Create your first webhook or bot command above.</div>';return}
 host.innerHTML=savedCommands.map(c=>'<article class="saved-command"><div class="saved-command-main"><span class="command-kind">'+(c.kind==='webhook'?'WEBHOOK':'DISCORD BOT')+'</span><strong>'+escapeHtml(c.name)+'</strong><p>'+escapeHtml(c.prompt)+'</p></div><div class="saved-command-actions"><button class="primary run-saved-command" data-id="'+escapeHtml(c.id)+'" type="button">Run</button><button class="outline delete-saved-command" data-id="'+escapeHtml(c.id)+'" type="button">Delete</button></div></article>').join('');
}
function addSavedCommand(kind,name,prompt){savedCommands.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),kind,name:name.trim(),prompt:prompt.trim()});persistCommands();renderCommands()}
$('#webhook-command-form').addEventListener('submit',e=>{e.preventDefault();const name=$('#webhook-command-name').value.trim(),prompt=$('#webhook-command-prompt').value.trim();if(!name||!prompt)return;addSavedCommand('webhook',name,prompt);e.target.reset()});
$('#bot-command-form').addEventListener('submit',e=>{e.preventDefault();const name=$('#bot-command-name').value.trim(),prompt=$('#bot-command-prompt').value.trim();if(!name||!prompt)return;addSavedCommand('bot',name,prompt);e.target.reset()});
$('#clear-commands').addEventListener('click',()=>{if(!savedCommands.length)return;if(!confirm('Delete all saved commands from this device?'))return;savedCommands=[];persistCommands();renderCommands()});
$('#saved-command-list').addEventListener('click',async e=>{
 const run=e.target.closest('.run-saved-command'),del=e.target.closest('.delete-saved-command');
 if(del){savedCommands=savedCommands.filter(c=>c.id!==del.dataset.id);persistCommands();renderCommands();return}
 if(!run)return;
 const command=savedCommands.find(c=>c.id===run.dataset.id);if(!command)return;
 if(command.kind==='webhook'){
   const webhookUrl=prompt('Paste YOUR Discord webhook URL for this run. MadPort will not save it:');
   if(!webhookUrl)return;
   await sendSavedCommand(run,'/api/command-webhook',{webhookUrl,message:command.prompt});
 }else{
   const botToken=prompt('Paste your Discord bot token for this run. MadPort will not save it:');
   if(!botToken)return;
   const channelId=prompt('Enter the Discord channel ID where your bot is allowed to send messages:');
   if(!channelId)return;
   await sendSavedCommand(run,'/api/command-bot',{botToken,channelId,message:command.prompt});
 }
});
async function sendSavedCommand(button,endpoint,payload){
 button.disabled=true;const old=button.textContent;button.textContent='Sending…';
 try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Command failed');button.textContent='Sent ✓';setTimeout(()=>{button.textContent=old;button.disabled=false},1800)}
 catch(error){alert(error.message);button.textContent=old;button.disabled=false}
}
renderCommands();
const socialPlaceholders={YouTube:'https://www.youtube.com/@yourchannel',TikTok:'https://www.tiktok.com/@youraccount',Instagram:'https://www.instagram.com/youraccount/'};
$('#social-platform').addEventListener('change',()=>{$('#social-account').placeholder=socialPlaceholders[$('#social-platform').value]});
$('#social-connect').addEventListener('click',async()=>{
 const platform=$('#social-platform').value,account=$('#social-account').value.trim(),loading=$('#social-loading'),feed=$('#social-feed'),button=$('#social-connect');
 if(!account){$('#social-account').focus();feed.textContent='Enter your '+platform+' account URL first.';return}
 let url;try{url=new URL(account);if(!['https:','http:'].includes(url.protocol))throw 0}catch{feed.textContent='Enter a valid account URL starting with https://';return}
 const host=url.hostname.toLowerCase();
 const allowed=platform==='YouTube'?['youtube.com','www.youtube.com','m.youtube.com']:platform==='TikTok'?['tiktok.com','www.tiktok.com','m.tiktok.com']:['instagram.com','www.instagram.com'];
 if(!allowed.includes(host)){feed.textContent='That URL does not look like a '+platform+' account URL.';return}
 button.disabled=true;loading.hidden=false;feed.textContent='';$('#social-loading-message').textContent='Preparing secure '+platform+' connection…';
 await new Promise(resolve=>setTimeout(resolve,1100));
 loading.hidden=true;button.disabled=false;
 feed.textContent='Your '+platform+' account URL was checked. Secure sign-in is not configured yet, so MadPort has not accessed your account or loaded a feed. The next step is to add the official '+platform+' authorization flow and approved API permissions.';
});
$('#video-plan').addEventListener('click',()=>{const platform=$('#video-platform').value,account=$('#video-account').value.trim(),prompt=$('#video-prompt').value.trim(),status=$('#video-plan-status');if(!account||!prompt){status.textContent='Add your account URL and video prompt first.';return}try{const u=new URL(account);if(!['http:','https:'].includes(u.protocol))throw 0}catch{status.textContent='Enter a valid account URL starting with https://';return}status.textContent='Video plan prepared for '+platform+' ('+account+'). Prompt saved in this page only. Automatic video creation and publishing are not connected yet; they require an approved publishing integration and your account authorization.'});
loadSites();
const audio=$('#background-audio');
let localMusicUrl=null;
$('#music-file').addEventListener('change',()=>{const file=$('#music-file').files[0];if(!file)return;if(localMusicUrl)URL.revokeObjectURL(localMusicUrl);localMusicUrl=URL.createObjectURL(file);audio.src=localMusicUrl;$('#music-status').textContent='Selected: '+file.name+' — press Play music.';$('#music-play').textContent='Play music'});
$('#music-play').addEventListener('click',async()=>{if(!audio.src){const raw=$('#music-url').value.trim();if(!raw){$('#music-status').textContent='Choose an audio file or paste a direct audio URL first.';return}try{const u=new URL(raw);if(!['http:','https:'].includes(u.protocol))throw 0;audio.src=u.href}catch{$('#music-status').textContent='Enter a valid direct audio URL.';return}}if(audio.paused){try{await audio.play();$('#music-play').textContent='Pause music';$('#music-status').textContent='Background music is playing.'}catch{$('#music-status').textContent='This audio could not be played. Check the URL or file format.'}}else{audio.pause();$('#music-play').textContent='Play music';$('#music-status').textContent='Music paused.'}});
$('#music-mute').addEventListener('click',()=>{audio.muted=!audio.muted;$('#music-mute').textContent=audio.muted?'Unmute':'Mute'});
$('#music-volume').addEventListener('input',e=>{audio.volume=Number(e.target.value);if(audio.volume>0)audio.muted=false});
audio.volume=0.35;
function videoEmbed(raw){const u=new URL(raw);if(!['http:','https:'].includes(u.protocol))throw Error('Only http and https video URLs are supported.');const h=u.hostname.toLowerCase();let id='';
if(['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','youtu.be'].includes(h)){if(h==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';else if(u.pathname==='/watch')id=u.searchParams.get('v')||'';else id=u.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1]||'';if(!/^[\w-]{6,}$/.test(id))throw Error('That YouTube video URL could not be recognised.');return {type:'iframe',src:'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?rel=0',label:'YouTube player loaded. Use the YouTube quality menu to select 2160p/4K if the source offers it.'}}
if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(h)){id=u.pathname.split('/').filter(Boolean).pop()||'';if(!/^\d+$/.test(id))throw Error('That Vimeo video URL could not be recognised.');return {type:'iframe',src:'https://player.vimeo.com/video/'+id,label:'Vimeo player loaded. Available quality depends on the source and your Vimeo playback options.'}}
if(/\.(mp4|webm|ogg)(?:$|\?)/i.test(u.pathname+u.search))return {type:'video',src:u.href,label:'Direct video loaded. The browser will offer quality supported by this video file.'};
throw Error('This link is not a supported YouTube, Vimeo or direct MP4/WebM/OGG video URL. Some social links block embedded playback.');
}
$('#load-media-video').addEventListener('click',()=>{const raw=$('#media-video-url').value.trim(),frame=$('#media-video-frame'),status=$('#media-video-status');if(!raw){status.textContent='Paste a video URL first.';return}try{const v=videoEmbed(raw);if(v.type==='iframe'){frame.innerHTML='<iframe title="Video player" src="'+escapeHtml(v.src)+'" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>'}else{frame.innerHTML='<video controls playsinline preload="metadata" src="'+escapeHtml(v.src)+'"></video>'}status.textContent=v.label}catch(e){frame.innerHTML='<span class="muted">Your video will appear here.</span>';status.textContent=e.message}});
