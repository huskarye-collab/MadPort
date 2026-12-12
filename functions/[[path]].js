const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHtml=html=>html.replace(/<head([^>]*)>/i,`<head$1><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'">`);
export async function onRequest({request,env,next}) {
 const url=new URL(request.url);
 if(url.pathname==="/"||url.pathname.startsWith("/api/")||url.pathname.includes("."))return next();
 if(!env.SITES)return next();
 let slug;
 try{slug=decodeURIComponent(url.pathname.slice(1)).split("/")[0];}catch{return new Response("Not found",{status:404});}
 if(!slug)return next();
 const site=await env.SITES.get(slug,"json");
 if(!site)return next();
 if(!site.html){
  const legacy=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(site.title||slug)}</title></head><body style="font-family:Arial,sans-serif;padding:40px;line-height:1.6"><h1>${esc(site.title||slug)}</h1><p>${esc(site.prompt||"This older MadPort page can be regenerated in the Website Maker.")}</p><p>Made with MadPort</p></body></html>`;
  return new Response(legacy,{headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","cache-control":"public, max-age=60"}});
 }
 const document=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(site.title)}</title><meta name="referrer" content="no-referrer"><style>html,body{margin:0;width:100%;min-height:100%;}iframe{display:block;width:100%;height:100vh;border:0}</style></head><body><iframe title="${esc(site.title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${esc(safeHtml(site.html))}"></iframe></body></html>`;
 return new Response(document,{headers:{"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","cache-control":"public, max-age=60"}});
}