# MadPort
This website is a multiwebsite, where it has so many redirections to all website in Google. You can make websites too!


## Current starter setup

The first MadPort interface is now in this repository:
- Google-inspired search homepage
- Gemini AI website generation → live preview → Done → website-name publishing flow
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

The APIs provide `POST /api/generate` for AI HTML generation, `GET /api/sites` and `POST /api/sites` for publishing; published pages are served at `/your-site-name`.

### Important starter limitations
- The preview currently uses a simple built-in template. It is not yet connected to ChatGPT or another AI provider.
- Search currently finds MadPort-published sites and opens a URL entered by the visitor. Internet-wide search needs a search provider.
- Bot/webhook cards are starter UI only. Real bot deployment and authorization require official APIs and secure credentials.
- Add accounts, ownership checks, rate limits and moderation before allowing public publishing.
- Cloudflare free-tier limits apply; free hosting cannot promise unlimited capacity or permanent uptime.
- The `madport.pages.dev` address is only available if the Cloudflare Pages project name `madport` is available.

## Webhook & Bot Command Center

The dashboard now lets visitors create saved webhook commands and Discord bot commands. Each command stores only its name and message prompt in that browser's local storage. When the visitor presses **Run**, MadPort asks for their own webhook URL, or their bot token and destination channel ID, then sends the message through a Cloudflare Pages Function.

- `POST /api/command-webhook`: sends a message through the user's own Discord webhook.
- `POST /api/command-bot`: sends a message through the user's own Discord bot to a channel the bot can access.
- No Discord secrets are written to GitHub, Cloudflare variables, or local storage by this implementation. The credentials are supplied for that individual request and are not intentionally persisted by MadPort.
- Users must create their webhook in Discord and have permission to manage webhooks. For bot sending, they must create their own Discord application/bot, invite it to the server with appropriate permissions, and provide the destination channel ID.
- The bot feature sends messages on button press; it does not register slash commands or listen for Discord messages.
- Commands are saved in the current browser/device only. There is no MadPort account or cloud sync yet.
- “Available 24/7” means the saved Run feature is available whenever MadPort and Cloudflare Pages are reachable. It does not mean commands run on a timer or continuously in the background.
- Never share a webhook URL or bot token. If exposed, regenerate the webhook or reset the bot token in Discord's Developer Portal.

No Cloudflare environment variables are required for these two command endpoints. Cloudflare Pages Functions must be enabled by deploying this repository as a Pages project.

## New homepage features

- **YouTube Feed:** visitors can paste a YouTube video URL and watch it in an embedded player. This is not an automatic subscriptions feed.
- **FlightRadar24:** a dashboard shortcut opens FlightRadar24, where visitors can use the map and available aircraft 3D views. MadPort does not embed live flight data or provide its own 2D/3D tracker.
- **Video Studio:** visitors can choose YouTube, Twitch, TikTok, or Instagram, enter an account URL and a prompt, and prepare a video brief. Actual AI video generation and automatic publishing are not implemented; each platform requires approved API access, OAuth/account authorization, and a video-generation service.
- **AI ecosystem:** ChatGPT, Claude, Grok, Gemini and “10+ more” are displayed as planned provider integrations only. No provider is currently connected, so MadPort must not be described as powered by them until integrations are configured.
