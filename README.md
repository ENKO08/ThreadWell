# Threadwell

From scattered passion to one excellent piece.

Threadwell takes a poem, story, prose piece, drama or article through six stages: Gather, Shape, Write, Polish, Film and Share.

## Files

- `index.html`: the whole app
- `host.js`: connects the app to suggestions, file saving and speech
- `api/ask.js`: the server function that asks Claude for suggestions
- `logo.png`: the logo
- `manifest.webmanifest`, `sw.js` and the icons: make Threadwell installable and usable offline

## Put it on Vercel

1. In Vercel, choose **Add New > Project** and import this repository.
2. Leave the framework as **Other** and the build settings empty.
3. Add these environment variables:
   - `ANTHROPIC_API_KEY`: a key from the Claude Console
   - `INVITE_CODE`: any long phrase you will give to invited writers
4. Deploy.

If you add or change a variable later, redeploy for it to take effect. Without both variables the app still works, with suggestions hidden.

## Good to know

- Pieces are saved in each writer's own browser. There are no accounts, so work does not follow a writer to another device.
- Suggestions are paid for by the owner of the API key. Set a spending limit in the Claude Console, and change `INVITE_CODE` if it spreads.
- Never put real keys in this repository.
