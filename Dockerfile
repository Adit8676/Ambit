FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt && useradd --create-home relay && mkdir /data && chown relay:relay /data
COPY backend/src ./backend/src
COPY frontend/public ./frontend/public
USER relay
ENV RELAY_DATA_DIR=/data PORT=8080
WORKDIR /app/backend/src
EXPOSE 8080
CMD ["sh","-c","exec waitress-serve --listen=0.0.0.0:${PORT} app:app"]
