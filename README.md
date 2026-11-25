# Symbol Press

Symbol Press renders equations, circuit symbols, and graphs in the browser and exports transparent PNGs and SVGs.

## AI mode

Choose **AI**, describe a drawing, and select **Generate**. Use **Apply edit** to revise the current drawing or **New drawing** to start again. The conversation lasts for the current page session.

The Vercel function at `/api/draw` sends the request, the current drawing, and up to four recent requests to `openai/gpt-4.1-mini` through Vercel AI Gateway. It uses the deployment’s OIDC identity or a server-side `AI_GATEWAY_API_KEY`. The Vercel team needs AI Gateway access and available credits.

## Development

Run `npm ci` and `npm test`. Use `vercel dev` with the linked Vercel project to run both the app and its AI endpoint locally. A gateway key for local development can be set in `.env.local`.

`npm run build` produces the static assets in `dist`. Vercel deploys the `api` directory as a function alongside those assets.
