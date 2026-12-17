FROM node:22.17.0-alpine
WORKDIR /app
COPY --chown=node:node server.cjs Interface_Complete.html ./
COPY --chown=node:node src/moteur_individuel.js src/planification_flotte.js ./src/
COPY --chown=node:node data/demo_lots.json ./data/
COPY --chown=node:node models/modele_portable.json ./models/
RUN mkdir -p /app/runtime && chown node:node /app/runtime
ENV PORT=8080 HOST=0.0.0.0 JOURNAL_DIR=/app/runtime
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node","server.cjs"]
