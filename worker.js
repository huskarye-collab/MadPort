const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const validHtml=html=>/^<!doctype html[\s>]/i.test(html)&&/<\/html>\s*$/i.test(html);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHtml=html=>html.replace(/<head([^>]*)>/i,`<head$1><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">`);


async function listModels(env){
 const results=await Promise.allSettled([
  fetch("https://openrouter.ai/api/v1/models?output_modalities=all&sort=most-popular",{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error&&d.error.message||"OpenRouter catalogue unavailable");return (d.data||[]).filter(m=>m.id&&m.name).map(m=>({id:m.id,name:m.name,contextLength:m.context_length||null,outputModalities:m.architecture&&Array.isArray(m.architecture.output_modalities)?m.architecture.output_modalities:["unknown"],canGenerateText:!!(m.architecture&&Array.isArray(m.architecture.output_modalities)&&m.architecture.output_modalities.includes("text")),provider:"OpenRouter",generationReady:!!env.OPENROUTER_API_KEY&&!!(m.architecture&&Array.isArray(m.architecture.output_modalities)&&m.architecture.output_modalities.includes("text")),discoveryOnly:!env.OPENROUTER_API_KEY}));}),
  fetch("https://huggingface.co/api/models?pipeline_tag=text-generation&limit=1000&sort=downloads",{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)}).then(async r=>{if(!r.ok)throw new Error("Hugging Face catalogue unavailable");const d=await r.json();return (d||[]).filter(m=>m.id).map(m=>({id:"hf:"+m.id,name:m.id.split("/").pop()+" (Hugging Face)",contextLength:null,outputModalities:["text"],canGenerateText:false,provider:"Hugging Face",generationReady:false,discoveryOnly:true}));})
 ]);
 const models=[],errors=[];
 if(results[0].status==="fulfilled")models.push(...results[0].value);else errors.push("OpenRouter");
 let hfDiscovery=[];
 if(results[1].status==="fulfilled")hfDiscovery=results[1].value;else errors.push("Hugging Face catalogue");
 models.push(...hfDiscovery);
 let hfReadyCount=0;
 if(env.HF_TOKEN){
  try{
   const response=await fetch("https://router.huggingface.co/v1/models",{headers:{accept:"application/json",authorization:"Bearer "+env.HF_TOKEN},signal:AbortSignal.timeout(20000)});
   const data=await response.json();
   if(!response.ok)throw new Error("Hugging Face inference model list unavailable");
   const routed=(data.data||[]).filter(m=>m.id).map(m=>({id:"hf:"+m.id,name:(m.name||m.id)+" (Hugging Face Inference)",contextLength:m.context_length||null,outputModalities:["text"],canGenerateText:true,provider:"Hugging Face Inference",generationReady:true,discoveryOnly:false}));
   const readyIds=new Set(routed.map(m=>m.id));
   for(let i=0;i<models.length;i++){if(models[i].provider==="Hugging Face"&&readyIds.has(models[i].id)){const active=routed.find(m=>m.id===models[i].id);models[i]={...models[i],...active};}}
   const existing=new Set(models.map(m=>m.id));
   for(const model of routed){if(!existing.has(model.id))models.push(model);}
   hfReadyCount=routed.length;
  }catch{errors.push("Hugging Face inference status");}
 }
 if(env.GEMINI_API_KEY){
  try{
   const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models?key="+encodeURIComponent(env.GEMINI_API_KEY),{headers:{accept:"application/json"},signal:AbortSignal.timeout(20000)});
   const data=await response.json();
   if(!response.ok)throw new Error("Gemini model list unavailable");
   const gemini=(data.models||[]).filter(m=>m.name&&!/^models\/gemini-2\.5-/.test(m.name)&&Array.isArray(m.supportedGenerationMethods)&&m.supportedGenerationMethods.includes("generateContent")).map(m=>{const id=m.name.replace(/^models\//,"");return {id:"gm:"+id,name:(m.displayName||id)+" (Google Gemini)",contextLength:m.inputTokenLimit||null,outputModalities:["text"],canGenerateText:true,provider:"Google Gemini",generationReady:true,discoveryOnly:false};});
   gemini.sort((a,b)=>(a.id==="gm:gemini-3.8-flash"?0:a.id==="gm:gemini-3.5-flash-lite"?1:2)-(b.id==="gm:gemini-3.8-flash"?0:b.id==="gm:gemini-3.5-flash-lite"?1:2));
   models.unshift(...gemini);
  }catch{errors.push("Google Gemini model catalogue");}
 }
 const unique=Array.from(new Map(models.map(m=>[m.id,m])).values());
 const ready=unique.filter(m=>m.generationReady).length;
 return json({models:unique,total:unique.length,generationReady:ready,discoveryOnly:unique.length-ready,sources:["OpenRouter","Hugging Face","Google Gemini"],googleGeminiConnected:!!env.GEMINI_API_KEY,huggingFaceInferenceConnected:!!env.HF_TOKEN&&hfReadyCount>0,partialSources:errors,note:"Only provider models with configured credentials and a supported generation endpoint are marked ready. Add HF_TOKEN to enable supported Hugging Face Inference models; OpenRouter models require OPENROUTER_API_KEY."});
}
async function generate(request,env){
 const origin=request.headers.get("Origin"),url=new URL(request.url);
 if(origin&&origin!==url.origin)return json({error:"Request origin not allowed."},403);
 let body;try{body=await request.json();}catch{return json({error:"Invalid request body."},400);}
 const prompt=String(body.prompt||"").trim();
 if(prompt.length<5||prompt.length>2000)return json({error:"Describe your website in 5 to 2000 characters."},400);
 const models=Array.isArray(body.models)?Array.from(new Set(body.models.map(x=>String(x).trim()).filter(x=>/^(?:hf:|gm:)?[A-Za-z0-9._:/-]{1,180}$/.test(x)))):[];
 if(!models.length)return json({error:"Select at least one AI model."},400);
 if(models.length>1000)return json({error:"Too many selected models. Please select a smaller model group."},400);
 const openRouterModels=models.filter(id=>!id.startsWith("hf:")&&!id.startsWith("gm:"));
 const hfModels=models.filter(id=>id.startsWith("hf:")).map(id=>id.slice(3));
 const geminiModels=models.filter(id=>id.startsWith("gm:")).map(id=>id.slice(3));
 const base="Create a polished, responsive, functional single-page website for MadPort from this request:\n"+prompt+"\n\nReturn ONLY a complete HTML5 document. Begin with <!doctype html> and end with </html>. Include all CSS and JavaScript inline. No external resources, network calls, trackers, credential collection, or external account claims. Use semantic accessible HTML, attractive design, and working local interactions. Keep the page concise enough to finish completely.";
 const compact="Build a concise, complete, responsive HTML5 website for this request: "+prompt+". Return only HTML, from <!doctype html> through </html>. Include inline CSS and JavaScript. Keep the implementation compact and functional.";
 const parseOpenAI=result=>{
  const choice=result.choices&&result.choices[0],content=choice&&choice.message&&choice.message.content;
  let html=typeof content==="string"?content:Array.isArray(content)?content.map(p=>p.text||"").join(""):"";
  html=html.trim().replace(/^\x60{3}(?:html)?\s*/i,"").replace(/\s*\x60{3}$/,"").trim();
  const docStart=html.search(/<!doctype html\s*>/i);if(docStart>0)html=html.slice(docStart).trim();if(/^<html[\s>]/i.test(html))html="<!doctype html>"+html;
  return {html,model:result.model||"unknown"};
 };
 const payloadFor=text=>({messages:[{role:"system",content:"You are an expert web developer. Return only complete, safe HTML documents."},{role:"user",content:text}],temperature:0.2,max_tokens:12000});
 const errors=[];
 const makeResult=(html,model,provider,retried=false)=>json({html,model,provider,selectedModelCount:models.length,retried});
 const validResult=html=>validHtml(html)&&html.length<=300000;
 try{
  if(openRouterModels.length){
   if(!env.OPENROUTER_API_KEY)errors.push("OpenRouter is not connected (OPENROUTER_API_KEY is missing).");
   else{
    const headers={"content-type":"application/json","authorization":"Bearer "+env.OPENROUTER_API_KEY,"http-referer":url.origin,"x-title":"MadPort AI Website Maker"};
    try{
     const payload=payloadFor(base);payload.models=openRouterModels;
     const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(80000)});
     const result=await response.json();
     if(response.ok){const generated=parseOpenAI(result);if(validResult(generated.html))return makeResult(generated.html,generated.model,"OpenRouter");errors.push("OpenRouter fallback route returned incomplete HTML; trying selected models individually.");}
     else errors.push("OpenRouter fallback route: "+String(result.error&&result.error.message||"request failed").slice(0,220));
    }catch(e){errors.push("OpenRouter fallback route "+(e.name==="TimeoutError"?"timed out":"failed")+"; trying selected models individually.");}
    for(const model of openRouterModels.slice(0,12)){
     try{
      const payload=payloadFor(compact);payload.model=model;
      const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
      const result=await response.json();
      if(!response.ok){errors.push(model+": "+String(result.error&&result.error.message||"request failed").slice(0,140));continue;}
      const generated=parseOpenAI(result);if(validResult(generated.html))return makeResult(generated.html,generated.model||model,"OpenRouter",true);
      errors.push(model+": returned incomplete HTML.");
     }catch(e){errors.push(model+": "+(e.name==="TimeoutError"?"timed out":"request failed"));}
    }
   }
  }
  if(hfModels.length){
   if(!env.HF_TOKEN)errors.push("Hugging Face is not connected (HF_TOKEN is missing).");
   else{
    for(const model of hfModels.slice(0,12)){
     for(let attempt=0;attempt<2;attempt++){
      try{
       const response=await fetch("https://router.huggingface.co/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.HF_TOKEN},body:JSON.stringify({...payloadFor(attempt===0?base:compact),model}),signal:AbortSignal.timeout(35000)});
       const result=await response.json();
       if(!response.ok){errors.push(model+": "+String(result.error&&result.error.message||"inference unavailable").slice(0,150));break;}
       const generated=parseOpenAI(result);if(validResult(generated.html))return makeResult(generated.html,generated.model||model,"Hugging Face Inference",attempt>0);
       errors.push(model+": incomplete HTML"+(attempt===0?"; retrying with a shorter request.":"."));
      }catch(e){errors.push(model+": "+(e.name==="TimeoutError"?"timed out":"request failed"));break;}
     }
    }
   }
  }
  if(geminiModels.length){
   if(!env.GEMINI_API_KEY)errors.push("Google Gemini is not connected (GEMINI_API_KEY is missing).");
   else{
    for(const model of geminiModels.slice(0,12)){
     const requests=[{text:base,maxOutputTokens:4096,timeout:40000},{text:compact,maxOutputTokens:3072,timeout:30000}];
     for(let attempt=0;attempt<requests.length;attempt++){
      const job=requests[attempt];
      try{
       const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts:[{text:job.text}]}],generationConfig:{temperature:0.2,maxOutputTokens:job.maxOutputTokens}}),signal:AbortSignal.timeout(job.timeout)});
       const result=await response.json();
       if(!response.ok){errors.push(model+": "+String(result.error&&result.error.message||"Gemini request failed").slice(0,160));if([400,401,403,404].includes(response.status))break;continue;}
       const candidate=(result.candidates||[])[0],content=(candidate&&candidate.content&&candidate.content.parts||[]).map(part=>part.text||"").join("");
       let html=content.trim().replace(/^\x60{3}(?:html)?\s*/i,"").replace(/\s*\x60{3}$/,"").trim();
       const docStart=html.search(/<!doctype html\s*>/i);if(docStart>0)html=html.slice(docStart).trim();if(/^<html[\s>]/i.test(html))html="<!doctype html>"+html;
       if(validResult(html))return makeResult(html,model,"Google Gemini",attempt>0);
       errors.push(model+": "+String(candidate&&candidate.finishReason||"incomplete response")+"; trying a shorter request.");
      }catch(e){errors.push(model+": "+(e.name==="TimeoutError"?"timed out":"request failed")+"; "+(attempt===0?"retrying briefly.":""));}
     }
    }
   }
  }
  return json({error:errors.slice(0,5).join(" ")||"None of the selected models could generate the website. Try another supported model."},502);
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
  if(path==="/api/models"&&request.method==="GET")return listModels(env);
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
