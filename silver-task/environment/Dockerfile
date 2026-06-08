# Per-task environment for the auction farmer-payout report task.
#
# IMPORTANT (Silver rule): on the platform, the FROM line MUST be the exact
# approved repo image reference shown on the Repositories page for `efarmerke`.
# Replace the line below with that reference verbatim before submitting. The
# pinned public tag here is only so the task builds with local Harbor.
FROM node:20-bookworm

WORKDIR /app

# Bring in the repository (the build system strips the top-level folder and
# places this Dockerfile at the root, so COPY . . is correct).
COPY . .

# Install dependencies from the committed lockfile (lockfile-driven install).
RUN npm ci

# Reset to the broken base state this task is authored against.
RUN git reset --hard 8012123d24ce0b0c6c6caeca7f2d2c26cd814cae \
    && git clean -fd
