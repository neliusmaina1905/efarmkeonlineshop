#!/usr/bin/env bash
# Run the pytest suite for nginx-traffic-forensics and emit the reward marker.
set -u

TESTS_DIR="$(cd "$(dirname "$0")" && pwd)"
REWARD_DIR="/logs/verifier"
REWARD_FILE="${REWARD_DIR}/reward.txt"

ensure_reward_dir() {
    if mkdir -p "${REWARD_DIR}" 2>/dev/null; then
        return 0
    fi
    if command -v sudo >/dev/null 2>&1; then
        sudo mkdir -p "${REWARD_DIR}" 2>/dev/null || return 1
        sudo chmod 777 "${REWARD_DIR}" 2>/dev/null || true
        return 0
    fi
    return 1
}

write_reward() {
    local value="$1"
    if ! ensure_reward_dir; then
        echo "ERROR: cannot create ${REWARD_DIR}" >&2
        return 1
    fi
    if printf '%s\n' "${value}" > "${REWARD_FILE}" 2>/dev/null; then
        return 0
    fi
    if command -v sudo >/dev/null 2>&1; then
        printf '%s\n' "${value}" | sudo tee "${REWARD_FILE}" >/dev/null
        sudo chmod 666 "${REWARD_FILE}" 2>/dev/null || true
        return 0
    fi
    return 1
}

if ! python3 -c 'import pytest' 2>/dev/null; then
    echo "ERROR: pytest is not installed in the environment." >&2
    echo "It must be baked into environment/Dockerfile, not installed at test time." >&2
    write_reward 0
    exit 1
fi

cd "${TESTS_DIR}"
if python3 -m pytest -v --color=no -p no:cacheprovider "${TESTS_DIR}"; then
    write_reward 1
    echo "ALL TESTS PASSED"
    exit 0
else
    write_reward 0
    echo "TESTS FAILED"
    exit 1
fi
