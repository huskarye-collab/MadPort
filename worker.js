const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const validHtml=html=>/^<!doctype html[\s>]/i.test(html)&&/<\/html>\s*$/i.test(html);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHtml=html=>html.replace(/<head([^>]*)>/i,`<head$1><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">`);


async function listModels(){
 const results=await Promise.allSettled([
  fetch("https://openrouter.ai/api/v1/models?output_modalities=all&sort=most-popular",{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error&&d.error.message||"OpenRouter catalogue unavailable");return (d.data||[]).filter(m=>m.id&&m.name).map(m=>({id:m.id,name:m.name,contextLength:m.context_length||null,outputModalities:m.architecture&&Array.isArray(m.architecture.output_modalities)?m.architecture.output_modalities:["unknown"],canGenerateText:!!(m.architecture&&Array.isArray(m.architecture.output_modalities)&&m.architecture.output_modalities.includes("text")),provider:"OpenRouter",generationReady:!!(m.architecture&&Array.isArray(m.architecture.output_modalities)&&m.architecture.output_modalities.includes("text"))}));}),
  fetch("https://huggingface.co/api/models?pipeline_tag=text-generation&limit=300&sort=downloads",{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)}).then(async r=>{if(!r.ok)throw new Error("Hugging Face catalogue unavailable");const d=await r.json();return (d||[]).filter(m=>m.id).map(m=>({id:"hf:"+m.id,name:m.id.split("/").pop()+" (Hugging Face)",contextLength:null,outputModalities:["text"],canGenerateText:false,provider:"Hugging Face",generationReady:false,discoveryOnly:true}));})
 ]);
 const models=[],errors=[];
 if(results[0].status==="fulfilled")models.push(...results[0].value);else errors.push("OpenRouter");
 if(results[1].status==="fulfilled")models.push(...results[1].value);else errors.push("Hugging Face");
 const unique=Array.from(new Map(models.map(m=>[m.id,m])).values());
 const ready=unique.filter(m=>m.generationReady).length;
 return json({models:unique,total:unique.length,generationReady:ready,discoveryOnly:unique.length-ready,sources:["OpenRouter","Hugging Face"],partialSources:errors,note:"OpenRouter text-output models are available for website generation. Hugging Face entries are discovery-only until an inference provider is connected."});
}
async function generate(request,env){
 const origin=request.headers.get("Origin"),url=new URL(request.url);
 if(origin&&origin!==url.origin)return json({error:"Request origin not allowed."},403);
 if(!env.OPENROUTER_API_KEY)return json({error:"Multi-AI generation is not connected yet. Add OPENROUTER_API_KEY as a secret in the madport Worker, then try again."},503);
 let body;try{body=await request.json();}catch{return json({error:"Invalid request body."},400);}
 const prompt=String(body.prompt||"").trim();
 if(prompt.length<5||prompt.length>2000)return json({error:"Describe your website in 5 to 2000 characters."},400);
 const models=Array.isArray(body.models)?Array.from(new Set(body.models.map(x=>String(x).trim()).filter(x=>/^[A-Za-z0-9._:/-]{1,180}$/.test(x))) ): [];
 if(!models.length)return json({error:"Select at least one AI model."},400);
 if(models.length>1000)return json({error:"Too many selected models. Please select a smaller model group."},400);
 const base="Create a polished, responsive, functional single-page website for MadPort from this request:\n"+prompt+"\n\nReturn ONLY a complete HTML5 document. Begin with <!doctype html> and end with </html>. Include all CSS and JavaScript inline. No external resources, network calls, trackers, credential collection, or external account claims. Use semantic accessible HTML, attractive design, and working local interactions. Keep the page concise enough to finish completely.";
 const call=async(text,maxTokens)=>{
  const payload={messages:[{role:"system",content:"You are an expert web developer. Return only complete, safe HTML documents."},{role:"user",content:text}],temperature:0.2,max_tokens:maxTokens};
  if(models.length===1)payload.model=models[0];else payload.models=models;
  const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.OPENROUTER_API_KEY,"http-referer":url.origin,"x-title":"MadPort AI Website Maker"},body:JSON.stringify(payload),signal:AbortSignal.timeout(85000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error&&result.error.message||"The selected AI providers could not generate the website (HTTP "+response.status+").");
  const choice=result.choices&&result.choices[0],content=choice&&choice.message&&choice.message.content;
  let html=typeof content==="string"?content:Array.isArray(content)?content.map(p=>p.text||"").join(""):"";
  html=html.trim().replace(/^\`\`\`(?:html)?\s*/i,"").replace(/\s*\`\`\`$/,"").trim();
  const docStart=html.search(/<!doctype html\s*>/i);if(docStart>0)html=html.slice(docStart).trim();if(/^<html[\s>]/i.test(html))html="<!doctype html>"+html;
  return {html,finishReason:choice&&choice.finish_reason||"UNKNOWN",model:result.model||models[0]};
 };
 try{
  let result=await call(base,12000);
  if(!validHtml(result.html))result=await call("Regenerate from scratch as a SHORT complete HTML5 document. Output only HTML, starting with <!doctype html> and ending with </html>. Keep all code concise. User request: "+prompt,12000);
  if(!validHtml(result.html))return json({error:result.finishReason==="length"?"The selected AI stopped before finishing the page. Try a shorter description or choose a different model.":"The selected AI returned incomplete HTML. Try a simpler description or another selected model."},502);
  if(result.html.length>300000)return json({error:"The generated page is too large. Try a shorter description."},502);
  return json({html:result.html,model:result.model,selectedModelCount:models.length});
 }catch(e){return json({error:e.name==="TimeoutError"?"AI generation timed out. Try again or select fewer models.":e.message||"Could not reach the selected AI service."},502);}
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
 if(target.protocol!=="https:"||!["discord.com","www.discord.com"].includes(target.hostname)||!/^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(target.pathname))return json({error:"Only a valid official Discord webhook URL is accepted."},400);
 try{const sent=await fetch(target.href,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});if(!sent.ok)return json({error:"Discord rejected the message. Check that your webhook is still active."},502);return json({ok:true});}catch{return json({error:"Could not reach Discord."},502);}
}
async function commandBot(request){
 let body;try{body=await request.json();}catch{return json({error:"Invalid request."},400);}
 const message=String(body.message||"").trim(),token=String(body.botToken||"").trim(),channelId=String(body.channelId||"").trim();
 if(!message||message.length>1900)return json({error:"Message must be between 1 and 1900 characters."},400);
 if(!/^\d{17,20}$/.test(channelId))return json({error:"Enter a valid Discord channel ID."},400);
 if(token.length<20||token.length>256||/[\s]/.test(token))return json({error:"Enter a valid bot token."},400);
 try{const sent=await fetch("https://discord.com/api/v10/channels/"+channelId+"/messages",{method:"POST",headers:{"Authorization":"Bot "+token,"Content-Type":"application/json"},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});if(!sent.ok){if(sent.status===401)return json({error:"Discord rejected the bot token. Check the token and try again."},401);if(sent.status===403)return json({error:"The bot cannot send messages in that channel. Check its permissions and channel access."},403);if(sent.status===404)return json({error:"Channel not found. Check the channel ID and make sure the bot can access it."},404);return json({error:"Discord could not send the bot message. Check the bot and channel setup."},502);}return json({ok:true});}catch{return json({error:"Could not reach Discord."},502);}
}

export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==="/api/models"&&request.method==="GET")return listModels();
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
