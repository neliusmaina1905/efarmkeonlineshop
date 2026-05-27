FROM us-docker.pkg.dev/afterqueryai/silver-repo-images/efarmerke-kvyh4:v1@sha256:3a68ce2c324903c67578d64caf0d35b217ba65fd6433d377f5c3842b3f757e4e

ENTRYPOINT []

WORKDIR "/app/efarmerke"

RUN set -e \
 && git reset --hard 0a7669782db8b5cf393a408e4b550c7cfc254549 \
 && git clean -fd \
 && git checkout 0a7669782db8b5cf393a408e4b550c7cfc254549

RUN yarn install --frozen-lockfile

RUN mkdir -p /logs/verifier
