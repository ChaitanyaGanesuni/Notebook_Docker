# One small image: the gateway serves the built dashboard and its API from the same address.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Empty means "same address as this page".
ENV NEXT_PUBLIC_GATEWAY_URL="" NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /api
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=api /api/target/market-gateway.jar ./
COPY --from=web /web/out ./static
USER 1000
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+UseSerialGC"
EXPOSE 8080
CMD ["java", "-jar", "market-gateway.jar"]
