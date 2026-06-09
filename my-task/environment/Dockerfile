# Per-task environment for the auction payout ledger drift task.
#
# IMPORTANT (Silver rule): the FROM line is the exact approved repo image
# reference shown on the Repositories page for `efarmerke`, pinned by digest.
FROM us-docker.pkg.dev/afterqueryai/silver-repo-images/efarmerke-kvyh4:v1@sha256:3a68ce2c324903c67578d64caf0d35b217ba65fd6433d377f5c3842b3f757e4e

WORKDIR /app

# Bring in the repository. The build system strips the top-level task folder and
# places this Dockerfile at the repo root, so the build context is the repo and
# COPY . . is correct.
COPY . .

# Reset to the broken base state this task is authored against, then drop
# untracked files. node_modules is git-ignored, so it is preserved.
RUN git reset --hard 311d4b2556c734859ef9d4a6ac5a759f9b11a564 \
    && git clean -fd

# Install dependencies from the committed lockfile (lockfile-driven install).
# This brings in `next`, whose bundled babel compiler the harness uses to load
# the ESM API handler under plain Node. No extra test packages are added.
RUN npm ci
