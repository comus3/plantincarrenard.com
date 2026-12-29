FROM python:3.13-alpine
RUN apk upgrade --no-cache && adduser -D -H -u 10001 board && mkdir /data && chown 10001:10001 /data
COPY forum.py /app/forum.py
USER 10001
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FORUM_DATA=/data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8080/api/forum', timeout=2).status == 200 else 1)"
ENTRYPOINT ["python", "/app/forum.py"]
CMD ["serve"]
