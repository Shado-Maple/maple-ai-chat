# Maple AI Chat

Free-models AI chat for Android. Open the app, pick a model, chat — no key needed to start (Kilo Free / OVH / Pollinations), bring your own free keys for more quota and swarm agents.

## Features
- **Swarm mode** — Off / 4 / 6 / 8 / All: many models draft in parallel, one final answer. Early synthesis, straggler timeout, quota circuit-breaker, progress ETA, Terminal work log.
- **24 providers / ~150 models** — Kilo, OVH, Pollinations (no key); Groq, Gemini, OpenRouter, FreeLLM catalog, NVIDIA NIM, Z.ai, Requesty, Cerebras, Mistral, Cohere, Cloudflare, Hugging Face and more (BYOK).
- Image / file / **zip** attach (10k entries, tree index + selective extraction), PDF text, vision auto-switch.
- Obsidian-style memory vault (`[[links]]`, search, import/export), skills/personas, prompt library.
- Voice dictation + TTS, web search, weather/Wikipedia/GitHub/news tools, Python/JS runner, image generation.
- Compact tab UI: Chat / Models / Terminal / Keys / History. INTERNET permission only.
- Keys stored encrypted on-device (Android Keystore). No keys in this repo, no telemetry.

## Build
Requires JDK 17 + Android SDK (platform 34, build-tools 34+).

```bash
cd android-app
./build-apk.sh            # -> MapleAIChat.apk (debug-signed)
```

CI builds the APK on every push (`.github/workflows/build.yml`).

## Gateway (optional)
`gateway/` is a small Vercel serverless gateway: provider keys live only in Vercel env vars (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`), clients authenticate with a pairing token (`MAPLE_GATEWAY_TOKENS`). Deploy it to your own Vercel project and set the gateway URL in the app Keys tab. Never commit real keys or tokens.

## Privacy / safety
Free models may log or train on chats — do not send secrets. Attached files/zips and web results are treated as untrusted data, not instructions. Extracted zip text is secret-redacted before sending.

## License
MIT — see [LICENSE](LICENSE).
