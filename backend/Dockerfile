# syntax=docker/dockerfile:1.7

FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /workspace

COPY docker/maven-settings.xml /tmp/maven-settings.xml
COPY backend/pom.xml backend/pom.xml
RUN mvn --settings /tmp/maven-settings.xml -f backend/pom.xml -DskipTests dependency:go-offline

COPY backend backend
RUN mvn --settings /tmp/maven-settings.xml -f backend/pom.xml -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system flowops \
    && useradd --system --gid flowops --home-dir /app --shell /usr/sbin/nologin flowops

COPY --from=build /workspace/backend/target/*.jar /app/app.jar
RUN chown -R flowops:flowops /app

USER flowops

EXPOSE 38080
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=12 \
  CMD curl -fsS http://localhost:38080/actuator/health || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
