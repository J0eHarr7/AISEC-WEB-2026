# ═══════════════════════════════════════════════
#  Nobility Archives — CTF Challenge
#  CVE-2026-29000 | JWT Authentication Bypass
# ═══════════════════════════════════════════════

# ── Stage 1: Build ──────────────────────────────
FROM maven:3.9-eclipse-temurin-17 AS builder

WORKDIR /build

COPY pom.xml .
RUN mvn dependency:go-offline -q

COPY src ./src
RUN mvn clean package -DskipTests -q

# ── Stage 2: Run ────────────────────────────────
FROM eclipse-temurin:17-jre-alpine

WORKDIR /app

RUN addgroup -S ctf && adduser -S ctf -G ctf

COPY --from=builder /build/target/*.jar app.jar

RUN chown ctf:ctf app.jar
USER ctf

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]