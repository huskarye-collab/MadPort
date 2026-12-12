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

## Discord webhook sender setup

The homepage includes a protected Discord webhook sender. To enable it, open your Cloudflare Pages project and add these environment variables under **Settings → Variables and Secrets** for the Production environment:

- `DISCORD_WEBHOOK_URL`: your Discord channel webhook URL. Keep it private.
- `MADPORT_ACTION_KEY`: a long, private access key that you choose. Enter this key in MadPort when sending a message.

Save the variables and redeploy. Never put the webhook URL or access key in GitHub source code or share them publicly. Anyone who knows both the configured webhook endpoint and access key can send messages through that webhook. This is a single configured webhook sender, not Discord OAuth or a general bot creator. Telegram and WhatsApp are not connected yet.

## New homepage features

- **YouTube Feed:** visitors can paste a YouTube video URL and watch it in an embedded player. This is not an automatic subscriptions feed.
- **FlightRadar24:** a dashboard shortcut opens FlightRadar24, where visitors can use the map and available aircraft 3D views. MadPort does not embed live flight data or provide its own 2D/3D tracker.
- **Video Studio:** visitors can choose YouTube, Twitch, TikTok, or Instagram, enter an account URL and a prompt, and prepare a video brief. Actual AI video generation and automatic publishing are not implemented; each platform requires approved API access, OAuth/account authorization, and a video-generation service.
- **AI ecosystem:** ChatGPT, Claude, Grok, Gemini and “10+ more” are displayed as planned provider integrations only. No provider is currently connected, so MadPort must not be described as powered by them until integrations are configured.
