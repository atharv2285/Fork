FROM node:22-slim AS web
WORKDIR /opt/fork/web
RUN npm install -g pnpm@10.32.1
COPY web/package.json web/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

FROM python:3.12-slim
WORKDIR /opt/fork
COPY pyproject.toml requirements.lock ./
COPY forklab ./forklab
COPY --from=web /opt/fork/forklab/static/ ./forklab/static/
RUN pip install --no-cache-dir -c requirements.lock . && useradd -m fork && mkdir /data && chown fork /data
USER fork
ENV FORK_DB=sqlite:////data/fork.db
EXPOSE 7310
CMD ["forklab","serve","--container"]
