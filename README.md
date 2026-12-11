# MadPort
This website is a multiwebsite, where it has so many redirections to all website in Google. You can make websites too!


## Current starter setup

The first MadPort interface is now in this repository:
- Google-inspired search homepage
- Website prompt → preview → Done → website-name publishing flow
- Dashboard listing published sites
- Discord, Telegram and WhatsApp bot/webhook starter cards

### Cloudflare Pages deployment
1. In Cloudflare, open **Workers & Pages → Create → Pages → Connect to Git**.
2. Select `huskarye-collab/MadPort`, branch `main`.
3. Choose **None** for framework, leave build command blank, and set build output directory to `/`.
4. Deploy.
5. In the Pages project, open **Settings → Bindings → Add → KV namespace**.
6. Bind a KV namespace with variable name exactly `SITES`.
7. Redeploy so the Pages Functions receive the binding.

The API provides `GET /api/sites` and `POST /api/sites`; published pages are served at `/your-site-name`.

### Important starter limitations
- The preview currently uses a simple built-in template. It is not yet connected to ChatGPT or another AI provider.
- Search currently finds MadPort-published sites and opens a URL entered by the visitor. Internet-wide search needs a search provider.
- Bot/webhook cards are starter UI only. Real bot deployment and authorization require official APIs and secure credentials.
- Add accounts, ownership checks, rate limits and moderation before allowing public publishing.
- Cloudflare free-tier limits apply; free hosting cannot promise unlimited capacity or permanent uptime.
- The `madport.pages.dev` address is only available if the Cloudflare Pages project name `madport` is available.
