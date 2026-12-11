const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestPost({request,env}) {
  if(!env.DISCORD_WEBHOOK_URL || !env.MADPORT_ACTION_KEY) return json({error:'Discord is not configured yet. Add DISCORD_WEBHOOK_URL and MADPORT_ACTION_KEY in Cloudflare Pages environment variables.'},503);
  let body; try { body=await request.json(); } catch { return json({error:'Invalid request.'},400); }
  if(typeof body.accessKey!=='string' || body.accessKey.length>256 || body.accessKey!==env.MADPORT_ACTION_KEY) return json({error:'Incorrect MadPort access key.'},403);
  const message=String(body.message||'').trim();
  if(!message || message.length>1900) return json({error:'Message must be between 1 and 1900 characters.'},400);
  let target; try { target=new URL(env.DISCORD_WEBHOOK_URL); } catch { return json({error:'The configured Discord webhook URL is invalid.'},500); }
  if(target.protocol!=='https:' || target.hostname!=='discord.com' || !target.pathname.startsWith('/api/webhooks/')) return json({error:'Only official discord.com webhook URLs are accepted.'},500);
  try {
    const sent=await fetch(target.href,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});
    if(!sent.ok) return json({error:'Discord rejected the message. Check the webhook configuration.'},502);
    return json({ok:true});
  } catch { return json({error:'Could not reach Discord.'},502); }
}