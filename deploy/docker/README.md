# A Veynode gateway in Docker

On a server that a domain leads to, with the ports 80 and 443 open:

```sh
curl -O https://raw.githubusercontent.com/Veynode/veynode/main/deploy/docker/compose.yaml
echo "DOMAIN=gateway.example.com" > .env
docker compose up -d
```

Caddy gets the certificate by itself. Then open `https://gateway.example.com` and make your account right away: it is the only one that can be made, unless `OPEN_SIGNUP=1` is in `.env`. Your computers join with the line it shows.

- **Update**: `docker compose pull && docker compose up -d`.
- **A new password**: it sends no mail. The link is in `docker compose logs gateway`.
- **Its data** is the volume `data`: a SQLite file, and the secret that signs the sessions. Keep a copy.

With a proxy of your own, without Caddy:

```sh
docker run -d --name veynode-gateway --restart unless-stopped -p 127.0.0.1:11480:11480 -v veynode-gateway:/data \
  -e VEYNODE_GATEWAY_URL=https://gateway.example.com -e VEYNODE_ACCOUNT_TRUST_PROXY=1 ghcr.io/veynode/gateway
```

`VEYNODE_ACCOUNT_TRUST_PROXY=1` believes the proxy who asks (`X-Forwarded-For`), so only a proxy may reach the port. It has to pass on WebSockets.
