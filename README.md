# Threadwell

From scattered passion to one excellent piece.

Threadwell takes a poem, story, prose piece, drama or article through five stages: Gather, Shape, Write, Film and Share. Shaping orders the thoughts and improves the wording at the same time. The writer can say what setting, mood and emotion lie behind the piece, and those guide everything the app writes.

## Files

- `index.html`: the whole app
- `host.js`: connects the app to suggestions, file saving and speech
- `api/ask.js`: the server function that asks your chosen AI for writing help
- `logo.png`: the logo
- `manifest.webmanifest`, `sw.js` and the icons: make Threadwell installable and usable offline

## Put it on Vercel

1. In Vercel, choose **Add New > Project** and import this repository.
2. Leave the framework as **Other** and the build settings empty.
3. Add these environment variables:
   - `INVITE_CODE`: any long phrase you will give to invited writers
   - the key for one AI service, from the table below
4. Deploy.

If you add or change a variable later, redeploy for it to take effect. To check the setup, open `/api/ask` on your site. It shows `"ready": true` and the AI in use, or lists what is missing. It never shows the key.

Without a key and an invite code the app still works, with writing help hidden.

## Choose an AI

Save the key for one service. The app works out the rest.

| Service | Variable for the key | Model used |
|---|---|---|
| Google Gemini | `GEMINI_API_KEY` | `gemini-4-hydrogen` |
| OpenAI | `OPENAI_API_KEY` | `gpt-6.2-sol` |
| Claude | `ANTHROPIC_API_KEY` | `claude-sonnet-5-6` |
| OpenRouter | `OPENROUTER_API_KEY` | `~openai/gpt-sol-latest` |
| Groq | `GROQ_API_KEY` | `openai/gpt-oss-120b` |
| DeepSeek | `DEEPSEEK_API_KEY` | `deepseek-v4-pro` |
| Mistral | `MISTRAL_API_KEY` | `mistral-large-latest` |
| Vercel AI Gateway | `AI_GATEWAY_API_KEY` | `openai/gpt-6.2-sol` |

- **Another model:** set `AI_MODEL` to its exact name. Companies retire models, so check their list if you see a message about the model.
- **More than one key saved:** set `AI_PROVIDER` to the one to use: `gemini`, `openai`, `claude`, `openrouter`, `groq`, `deepseek`, `mistral`, `vercel` or `other`.
- **A service that isn't listed:** if it offers an OpenAI-compatible API, set `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL`. Add `AI_NAME` to show writers its name.
- **To add a service to the code:** copy a row in `SERVICES` at the top of `api/ask.js`.

Writers' words are sent to the service you choose. Free plans may let the company use that text to improve its products, so read its terms before you invite anyone.

## Good to know

- Pieces are saved in each writer's own browser. There are no accounts, so work does not follow a writer to another device.
- Suggestions are paid for by the owner of the API key. Set a spending limit with your AI service, and change `INVITE_CODE` if it spreads.
- Never put real keys in this repository.
