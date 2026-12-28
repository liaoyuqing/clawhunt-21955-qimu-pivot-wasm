# syntax=docker/dockerfile:1.7
# Pinned build/verification environment for qimu-pivot-wasm.
# Rust 1.83.0, wasm-pack 0.13.1, Node 20.18.1, Playwright 1.49.1 (Chromium 131), Python 3.11.
FROM rust:1.83.0-bookworm@sha256:a45bf1f5d9af0a23b26703b3500d70af1abff7f984a7abef5a104b42c02a292b AS rust
RUN rustup target add wasm32-unknown-unknown

FROM node:20.18.1-bookworm@sha256:968ca0550acc7589a8b1324401ec6e39ace53b2c82d2aed3a278e9ff491c2b1c
ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH \
    PYTHON=python3 \
    PYTHONIOENCODING=utf-8
COPY --from=rust /usr/local/rustup /usr/local/rustup
COPY --from=rust /usr/local/cargo /usr/local/cargo
RUN rustup default 1.83.0 \
    && rustup target add wasm32-unknown-unknown \
    && rustc --version && cargo --version \
    && npm install -g wasm-pack@0.13.1 \
    && wasm-pack --version \
    && apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /work
COPY verifier/ui/package.json verifier/ui/package-lock.json /work/verifier/ui/
RUN cd /work/verifier/ui \
    && npm ci --no-audit --no-fund \
    && npx playwright install --with-deps chromium
COPY . /work
CMD ["bash", "verifier/run.sh"]
