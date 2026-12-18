# Der Build-Kontext ist das Projekt-Wurzelverzeichnis, weil der gateway die
# Oberfläche aus web-ui/ mitbaut. npm läuft nur hier drin, auf dem Rechner
# braucht es kein Node.

# Stufe 1: Pakete holen. npm ci nimmt genau die Versionen aus package-lock.json.
# Zuerst nur die zwei Paketdateien kopieren: So muss Docker die Pakete nicht bei
# jeder Änderung am Quelltext neu laden.
FROM node:24-alpine AS dependencies
WORKDIR /build
COPY web-ui/package.json web-ui/package-lock.json ./
RUN npm ci
COPY web-ui/ ./

# Stufe 2: Tests der Oberfläche. Läuft nur, wenn man sie ausdrücklich verlangt:
#   docker build --target test -f gateway/Dockerfile .
FROM dependencies AS test
RUN npm test

# Stufe 3: aus TypeScript und React fertige Dateien für den Browser machen.
FROM dependencies AS build
RUN npm run build

# Stufe 4: laufen. Im fertigen Image sind nur nginx und die fertigen Dateien.
FROM nginx:1.28-alpine
COPY gateway/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/dist /usr/share/nginx/html
EXPOSE 80
