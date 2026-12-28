# @veynode/relay-cf

A gateway of your own, as a Cloudflare Worker. What a gateway is and answers is in [packages/relay](../../packages/relay/README.md); `scripts/build-gateway.ts` packs this Worker into `@veynode/gateway`, which [deploy/cloudflare](../../deploy/cloudflare) deploys.

- `src/index.ts`: accounts and devices in D1 (tables and session secret are made automatically by `openTables`), passwords hashed with `lightPasswords` to fit Cloudflare's free plan, and the relay in Durable Objects. By default only the first account can be made (`OPEN_SIGNUP=1` opens sign-up).
- `src/hub.ts`: the relay, one Durable Object for each account. It leaves the memory while its sockets are quiet, so what a socket is stands in its tags, and pings are answered without waking it.
- `src/hub.test.ts`: runs this Worker itself in Cloudflare's runtime (`wrangler dev`) with a local D1 database.
