# Builds the WebAssembly modules (girgs + wembed) into src/lib/wasm.
#   docker build -t iceberg-wasm .
#   docker run --rm -v "$PWD":/app iceberg-wasm
FROM emscripten/emsdk:3.1.64

RUN apt-get update && \
    apt-get install -y --no-install-recommends python3-pip && \
    pip3 install --no-cache-dir "cmake>=3.28,<4.0" && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
CMD ["sh", "-c", "emcmake cmake -B build -S wasm -DCMAKE_BUILD_TYPE=Release && cmake --build build -j$(nproc)"]
