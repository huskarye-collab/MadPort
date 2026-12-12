const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestPost({request}) {
  const origin=request.headers.get('Origin');
  if(origin){try{if(new URL(origin).origin!==new URL(request.url).origin)return json({error:'Cross-site requests are not accepted.'},403);}catch{return json({error:'Invalid request origin.'},403);}}
  let body; try { body=await request.json(); } catch { return json({error:'Invalid request.'},400); }
  const message=String(body.message||'').trim();
  if(!message||message.length>1900)return json({error:'Message must be between 1 and 1900 characters.'},400);
  let target;try{target=new URL(String(body.webhookUrl||''));}catch{return json({error:'Enter a valid Discord webhook URL.'},400);}
  if(target.protocol!=='https:'||!['discord.com','www.discord.com'].includes(target.hostname)||!/^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(target.pathname))return json({error:'Only a valid official Discord webhook URL is accepted.'},400);
  try{
    const sent=await fetch(target.href,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});
    if(!sent.ok)return json({error:'Discord rejected the message. Check that your webhook is still active.'},502);
    return json({ok:true});
  }catch{return json({error:'Could not reach Discord.'},502);}
}