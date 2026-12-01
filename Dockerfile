FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home relay && mkdir /data && chown relay:relay /data
COPY app.py recommender.py seed.py ./
COPY static ./static
USER relay
ENV RELAY_DATA_DIR=/data PORT=8080
EXPOSE 8080
CMD ["sh","-c","exec waitress-serve --listen=0.0.0.0:${PORT} app:app"]
