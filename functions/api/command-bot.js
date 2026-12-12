const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestPost({request}) {
  let body; try { body=await request.json(); } catch { return json({error:'Invalid request.'},400); }
  const message=String(body.message||'').trim(), token=String(body.botToken||'').trim(), channelId=String(body.channelId||'').trim();
  if(!message||message.length>1900)return json({error:'Message must be between 1 and 1900 characters.'},400);
  if(!/^\d{17,20}$/.test(channelId))return json({error:'Enter a valid Discord channel ID.'},400);
  if(token.length<20||token.length>256||/[\s]/.test(token))return json({error:'Enter a valid bot token.'},400);
  try{
    const sent=await fetch('https://discord.com/api/v10/channels/'+channelId+'/messages',{method:'POST',headers:{'Authorization':'Bot '+token,'Content-Type':'application/json'},body:JSON.stringify({content:message,allowed_mentions:{parse:[]}})});
    if(!sent.ok){if(sent.status===401)return json({error:'Discord rejected the bot token. Check the token and try again.'},401);if(sent.status===403)return json({error:'The bot cannot send messages in that channel. Check its permissions and channel access.'},403);if(sent.status===404)return json({error:'Channel not found. Check the channel ID and make sure the bot can access it.'},404);return json({error:'Discord could not send the bot message. Check the bot and channel setup.'},502);}
    return json({ok:true});
  }catch{return json({error:'Could not reach Discord.'},502);}
}