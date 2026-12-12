const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const validHtml=html=>/^<!doctype html[\\s>]/i.test(html)&&/<\\/html>\\s*$/i.test(html);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHtml=html=>html.replace(/<head([^>]*)>/i,`<head$1><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">`);

async function generate(request,env){
 const origin=request.headers.get("Origin"),url=new URL(request.url);
 if(origin&&origin!==url.origin)return json({error:"Request origin not allowed."},403);
 if(!env.GEMINI_API_KEY)return json({error:"AI generation is not configured yet. Add GEMINI_API_KEY in Worker secrets."},503);
 let body;try{body=await request.json();}catch{return json({error:"Invalid request body."},400);}
 const prompt=String(body.prompt||"").trim();
 if(prompt.length<5||prompt.length>2000)return json({error:"Describe your website in 5 to 2000 characters."},400);
 const instruction=`You are MadPort's website generator. Build a complete, polished, responsive website based on the user's description.
Return only one complete HTML document, starting with <!doctype html> and ending with </html>.
Put all CSS in a style element and all JavaScript in inline script elements.
Do not use external scripts, external stylesheets, remote fonts, external iframes, network requests, fetch, XMLHttpRequest, WebSocket, service workers, or browser storage.
Use only inline SVG, CSS shapes, and text for visuals. Make buttons and navigation work locally where possible.
Do not add analytics, trackers, credential collection, payment forms, or requests for sensitive personal information.
Do not claim that external accounts or services are connected.
Use semantic accessible HTML, responsive layouts, and attractive design.
User request:
${prompt}`;
 try{
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:instruction}]}],generationConfig:{temperature:0.35,maxOutputTokens:16000}}),signal:AbortSignal.timeout(55000)});
  const result=await response.json();
  if(!response.ok)return json({error:result.error?.message||"The AI provider could not generate the website."},502);
  let html=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
  html=html.replace(/^```(?:html)?\\s*/i,"").replace(/\\s*```$/,"").trim();
  if(!/^<!doctype html[\\s>]/i.test(html)||!/<\\/html>\\s*$/i.test(html))return json({error:"The AI did not return a complete HTML page. Please try again."},502);
  if(html.length>300000)return json({error:"The generated page is too large. Try a shorter description."},502);
  return json({html});
 }catch(e){return json({error:e.name==="TimeoutError"?"Website generation timed out. Please try again.":"Could not reach the AI service. Please try again."},502);}
}

async function sites(request,env){
 if(!env.SITES)return json({error:"Site publishing is not configured yet. Add the SITES KV binding."},503);
 if(request.method==="GET"){
  const keys=await env.SITES.list({limit:100}),list=[];
  for(const key of keys.keys){const value=await env.SITES.get(key.name,"json");if(value)list.push({slug:key.name,title:value.title,createdAt:value.createdAt});}
  return json({sites:list});
 }
 const origin=request.headers.get("Origin");if(origin&&origin!==new URL(request.url).origin)return json({error:"Request origin not allowed."},403);
 let body;try{body=await request.json();}catch{return json({error:"Invalid JSON."},400);}
 const slug=String(body.slug||"").toLowerCase().trim(),title=String(body.title||slug).trim().slice(0,100),prompt=String(body.prompt||"").trim().slice(0,2000),html=String(body.html||"");
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>48)return json({error:"Use letters, numbers and hyphens for the website name."},400);
 if(!validHtml(html))return json({error:"A complete generated HTML website is required. Generate a preview first."},400);
 if(html.length>300000)return json({error:"Website is too large to publish."},400);
 if(!prompt)return json({error:"Website description is required."},400);
 if(await env.SITES.get(slug))return json({error:"That website name is already taken. Choose another."},409);
 const record={slug,title,prompt,html,createdAt:new Date().toISOString()};
 await env.SITES.put(slug,JSON.stringify(record));
 return json({ok:true,site:{slug,title,createdAt:record.createdAt}},201);
}

async function commandWebhook(request){
 const origin=request.headers.get("Origin");
 if(origin){try{if(new URL(origin).origin!==new URL(request.url).origin)return json({error:"Cross-site requests are not accepted."},403);}catch{return json({error:"Invalid request origin."},403);}}
 let body;try{body=await request.json();}catch{return json({error:"Invalid request."},400);}
 const message=String(body.message||"").trim();if(!message||message.length>1900)return json({error:"Message must be between 1 and 1900 characters."},400);
 let target;try{target=new URL(String(body.webhookUrl||""));}catch{return json({error:"Enter a valid Discord webhook URL."},400);}
 if(target.protocol!=="https:"||!["discord.com","www.discord.com"].includes(target.hostname)||!/^\\/api\\/webhooks\\/\\d+\\/[A-Za-z0-9._-]+$/.test(target.pathname))return json({error:"Only a valid official Discord webhook URL is accepted."},400);
 try{const sent=await fetch(target.href,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});if(!sent.ok)return json({error:"Discord rejected the message. Check that your webhook is still active."},502);return json({ok:true});}catch{return json({error:"Could not reach Discord."},502);}
}
async function commandBot(request){
 let body;try{body=await request.json();}catch{return json({error:"Invalid request."},400);}
 const message=String(body.message||"").trim(),token=String(body.botToken||"").trim(),channelId=String(body.channelId||"").trim();
 if(!message||message.length>1900)return json({error:"Message must be between 1 and 1900 characters."},400);
 if(!/^\\d{17,20}$/.test(channelId))return json({error:"Enter a valid Discord channel ID."},400);
 if(token.length<20||token.length>256||/[\\s]/.test(token))return json({error:"Enter a valid bot token."},400);
 try{const sent=await fetch("https://discord.com/api/v10/channels/"+channelId+"/messages",{method:"POST",headers:{"Authorization":"Bot "+token,"Content-Type":"application/json"},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});if(!sent.ok){if(sent.status===401)return json({error:"Discord rejected the bot token. Check the token and try again."},401);if(sent.status===403)return json({error:"The bot cannot send messages in that channel. Check its permissions and channel access."},403);if(sent.status===404)return json({error:"Channel not found. Check the channel ID and make sure the bot can access it."},404);return json({error:"Discord could not send the bot message. Check the bot and channel setup."},502);}return json({ok:true});}catch{return json({error:"Could not reach Discord."},502);}
}

export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==="/api/generate"&&request.method==="POST")return generate(request,env);
  if(path==="/api/sites"&&(request.method==="GET"||request.method==="POST"))return sites(request,env);
  if(path==="/api/command-webhook"&&request.method==="POST")return commandWebhook(request);
  if(path==="/api/command-bot"&&request.method==="POST")return commandBot(request);
  if(path.startsWith("/api/"))return json({error:"API route not found."},404);
  if(path!=="/"&&!path.includes("." )&&env.SITES){
   let slug;try{slug=decodeURIComponent(path.slice(1)).split("/")[0];}catch{return new Response("Not found",{status:404});}
   if(slug){const site=await env.SITES.get(slug,"json");if(site){
    if(!site.html){const legacy=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(site.title||slug)}</title></head><body style="font-family:Arial,sans-serif;padding:40px;line-height:1.6"><h1>${esc(site.title||slug)}</h1><p>${esc(site.prompt||"This older MadPort page can be regenerated in the Website Maker.")}</p><p>Made with MadPort</p></body></html>`;return new Response(legacy,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60"}});}
    const document=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(site.title)}</title><meta name="referrer" content="no-referrer"><style>html,body{margin:0;width:100%;min-height:100%;}iframe{display:block;width:100%;height:100vh;border:0}</style></head><body><iframe title="${esc(site.title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${esc(safeHtml(site.html))}"></iframe></body></html>`;
    return new Response(document,{headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","cache-control":"public, max-age=60"}});
   }}
  }
  return env.ASSETS.fetch(request);
 }
};
