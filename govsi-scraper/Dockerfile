FROM apify/actor-node:20

COPY package*.json ./
# Brez --omit=optional: pdf-parse za branje PDF v Node 20 potrebuje izbirni @napi-rs/canvas
# (sicer se knjižnica ne naloži: »DOMMatrix is not defined«, izmerjeno 14. 10. 2026 pri nato-scraper;
# 7. 12. 2026 ponovljeno pri nasprotnem pregledu načrta SKP).
RUN npm install --omit=dev

COPY . ./

CMD npm start --silent
