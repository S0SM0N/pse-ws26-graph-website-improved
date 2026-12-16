#include <emscripten/bind.h>
#include <emscripten/val.h>
#include <string>
#include <vector>

#include "wembed.h"

// Statischer Puffer, damit der Speicher für Three.js nach Funktionsende erhalten bleibt
static std::vector<float> resultPositionsFlat;

// Echtes Grundgerüst für importierte Graphen
// flatEdges: [u0, v0, u1, v1, ...]
int computeEmbedding(int numNodes, const std::vector<int>& flatEdges, int dimension) {
    // Flache Kantenliste in wembed::Edge-Objekte umwandeln
    std::vector<wembed::Edge> edges;
    edges.reserve(flatEdges.size() / 2);

    for (size_t i = 0; i + 1 < flatEdges.size(); i += 2) {
        edges.emplace_back(
            static_cast<wembed::NodeId>(flatEdges[i]),
            static_cast<wembed::NodeId>(flatEdges[i + 1])
        );
    }

    auto graph = wembed::graphFromEdges(edges, static_cast<wembed::NodeId>(numNodes));

    // Optionen konfigurieren (hier kannst du später weitere Parameter aus JS durchreichen)
    wembed::Options opts;
    opts.embeddingDimension = dimension;
    opts.indexType = wembed::IndexKdTree;

    auto embedder = wembed::createEmbedder(graph, opts);
    embedder.calculateEmbedding();

    // Koordinaten für Three.js in einen flachen Float-Vektor schreiben
    const auto& coords = embedder.getCoordinates();
    resultPositionsFlat.clear();
    resultPositionsFlat.reserve(coords.size() * dimension);

    for (const auto& point : coords) {
        for (auto val : point) {
            resultPositionsFlat.push_back(static_cast<float>(val));
        }
    }

    return static_cast<int>(coords.size());
}

// Gibt einen direkten Float32Array-View auf resultPositionsFlat zurück (ohne Kopieren)
emscripten::val getPositions() {
    return emscripten::val(
        emscripten::typed_memory_view(resultPositionsFlat.size(), resultPositionsFlat.data())
    );
}

EMSCRIPTEN_BINDINGS(wembed_module) {
    emscripten::function("computeEmbedding", &computeEmbedding);
    emscripten::function("getPositions", &getPositions);

    // Nötig, damit std::vector<int> aus JS übergeben werden kann
    emscripten::register_vector<int>("VectorInt");
}