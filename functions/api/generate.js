const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});

export async function onRequestPost({request,env}) {
  const origin=request.headers.get("Origin");
  const requestUrl=new URL(request.url);
  if (origin && origin!==requestUrl.origin) return json({error:"Request origin not allowed."},403);
  if (!env.GEMINI_API_KEY) return json({error:"AI generation is not configured yet. Add GEMINI_API_KEY in Cloudflare Pages secrets."},503);

  let body;
  try { body=await request.json(); } catch { return json({error:"Invalid request body."},400); }
  const prompt=String(body.prompt||"").trim();
  if (prompt.length<5 || prompt.length>2000) return json({error:"Describe your website in 5 to 2000 characters."},400);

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

  try {
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",{
      method:"POST",
      headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
      body:JSON.stringify({
        contents:[{role:"user",parts:[{text:instruction}]}],
        generationConfig:{temperature:0.35,maxOutputTokens:16000}
      }),
      signal:AbortSignal.timeout(55000)
    });
    const result=await response.json();
    if(!response.ok) return json({error:result.error?.message||"The AI provider could not generate the website."},502);
    let html=(result.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
    html=html.replace(/^\`\`\`(?:html)?\s*/i,"").replace(/\s*\`\`\`$/,"").trim();
    if(!/^<!doctype html[\s>]/i.test(html) || !/<\/html>\s*$/i.test(html)) return json({error:"The AI did not return a complete HTML page. Please try again."},502);
    if(html.length>300000) return json({error:"The generated page is too large. Try a shorter description."},502);
    return json({html});
  } catch(e) {
    return json({error:e.name==="TimeoutError"?"Website generation timed out. Please try again.":"Could not reach the AI service. Please try again."},502);
  }
}