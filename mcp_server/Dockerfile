FROM python:3.14.4-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app/mcp_server
COPY requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt && useradd --create-home twiggy
COPY . .
RUN chmod -R a+rX /app/mcp_server
USER twiggy
EXPOSE 8001
CMD ["python", "-m", "app.server"]
