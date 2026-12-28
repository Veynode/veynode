# A gateway of your own for Veynode. compose.yaml beside it runs it with https.
FROM oven/bun:1.4.2-slim
WORKDIR /app
# A version, or the address of a packed one.
ARG GATEWAY=latest
RUN echo '{"private":true}' > package.json \
  && bun add "@veynode/gateway@$GATEWAY" \
  && rm -rf /root/.bun/install/cache \
  && mkdir /data && chown bun:bun /data
USER bun
ENV VEYNODE_GATEWAY_DATA=/data
VOLUME /data
EXPOSE 11480
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD ["bun", "-e", "process.exit((await fetch('http://127.0.0.1:11480/')).ok ? 0 : 1)"]
CMD ["bun", "node_modules/@veynode/gateway/server.js"]
