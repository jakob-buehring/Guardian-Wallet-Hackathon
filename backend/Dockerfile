FROM maven:3-eclipse-temurin-25 AS build
WORKDIR /build

COPY pom.xml guardian_api_v1.yaml ./
RUN --mount=type=cache,target=/root/.m2 mvn -q dependency:go-offline

COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -q clean package -DskipTests

FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
COPY --from=build /build/target/*.jar app.jar
EXPOSE 8081
ENTRYPOINT ["java", "-jar", "app.jar"]
