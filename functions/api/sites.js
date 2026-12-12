const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const validHtml=html=>/^<!doctype html[\s>]/i.test(html)&&/<\/html>\s*$/i.test(html);
export async function onRequestGet({env}) {
 if(!env.SITES)return json({error:"Site publishing is not configured yet."},503);
 const keys=await env.SITES.list({limit:100});const sites=[];
 for(const key of keys.keys){const value=await env.SITES.get(key.name,"json");if(value)sites.push({slug:key.name,title:value.title,createdAt:value.createdAt});}
 return json({sites});
}
export async function onRequestPost({request,env}) {
 const origin=request.headers.get("Origin");if(origin&&origin!==new URL(request.url).origin)return json({error:"Request origin not allowed."},403);
 if(!env.SITES)return json({error:"Site publishing is not configured yet."},503);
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