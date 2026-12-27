# A Veynode gateway on Cloudflare

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Veynode/veynode/tree/main/deploy/cloudflare)

The button copies this folder into a repository of yours, makes the database and deploys the Worker. Then open its address, `https://veynode-gateway.<your name>.workers.dev`, and make your account right away: it is the only one that can be made, unless you set `OPEN_SIGNUP` to `1`. Your computers join with the line it shows.

Without the button, in a copy of this folder: `npm install && npx wrangler login && npm run deploy`.

- **A domain of your own**: in the dashboard, Workers, veynode-gateway, Settings, Domains. Add it before you make your account: passkeys and computers belong to the address they were added at.
- **Update**: deploy again. It takes the newest `@veynode/gateway`, as long as no lock file is in your repository. The accounts stay.
- **A new password**: it sends no mail. The link is in the logs of the Worker.
