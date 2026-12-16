#include <emscripten/bind.h>
#include <emscripten/val.h>
#include <cmath>
#include "Graph_data.h"

namespace {
    emscripten::val copyFloatArray(const std::vector<float>& values) {
    auto view = emscripten::val(
        emscripten::typed_memory_view(values.size(), values.data()));
    return emscripten::val::global("Float32Array").new_(view);
    }

    emscripten::val copyUint32Array(const std::vector<std::uint32_t>& values) {
    auto view = emscripten::val(
        emscripten::typed_memory_view(values.size(), values.data()));
    return emscripten::val::global("Uint32Array").new_(view);
    }

    emscripten::val toJsGraph(const GraphDataGIRG& graph, int dimension) {
    std::vector<float> positions(graph.positions.size() * dimension, 0.0f);
    for (std::size_t node = 0; node < graph.positions.size(); ++node) {
        const auto& point = graph.positions[node];

        for (std::size_t axis = 0; axis < dimension; ++axis) {
            positions[node * dimension + axis] = static_cast<float>(point[axis]);
        }
    }

    std::vector<std::uint32_t> edges;
    edges.reserve(graph.edges.size() * 2);
    for (const auto& edge : graph.edges) {
        edges.push_back(static_cast<std::uint32_t>(edge.first));
        edges.push_back(static_cast<std::uint32_t>(edge.second));
    }

    std::vector<float> weights;
    weights.reserve(graph.weights.size());
    for (double weight : graph.weights) {
        weights.push_back(static_cast<float>(weight));
    }

    auto result = emscripten::val::object();
    result.set("nodeCount", static_cast<int>(graph.positions.size()));
    result.set("positions", copyFloatArray(positions));
    result.set("edges", copyUint32Array(edges));
    result.set("weights", copyFloatArray(weights));
    return result;
    }

emscripten::val toJsGraph(const GraphDataHRG& graph) {
    std::vector<float> positions(graph.radii.size() * 3, 0.0f);

    // Hyperbolische Polarkoordinaten für die 2D-Ansicht in x/y umrechnen.
    for (std::size_t node = 0; node < graph.radii.size(); ++node) {
        positions[node * 3] =
            static_cast<float>(graph.radii[node] * std::cos(graph.angles[node]));
        positions[node * 3 + 1] =
            static_cast<float>(graph.radii[node] * std::sin(graph.angles[node]));
        // z bleibt 0
    }

    std::vector<std::uint32_t> edges;
    edges.reserve(graph.edges.size() * 2);
    for (const auto& edge : graph.edges) {
        edges.push_back(static_cast<std::uint32_t>(edge.first));
        edges.push_back(static_cast<std::uint32_t>(edge.second));
    }

    auto result = emscripten::val::object();
    result.set("nodeCount", static_cast<int>(graph.radii.size()));
    result.set("sourceDimension", 2);
    result.set("positions", copyFloatArray(positions));
    result.set("edges", copyUint32Array(edges));
    result.set("weights", copyFloatArray({}));
    result.set("radii", copyFloatArray(std::vector<float>(
        graph.radii.begin(), graph.radii.end())));
    result.set("angles", copyFloatArray(std::vector<float>(
        graph.angles.begin(), graph.angles.end())));
    return result;
    }

}


EMSCRIPTEN_BINDINGS(graph_module) {

    emscripten::function("generateGIRGWithGirgs", emscripten::optional_override(
        [](int n,
           int dimension,
           double powerLawExponent,
           double alpha,
           double averageDegree,
           int weightsSeed,
           int positionsSeed,
           int samplingSeed) {
            return toJsGraph(generateGIRGWithGirgs(
                n, dimension, powerLawExponent, alpha, averageDegree,
                weightsSeed, positionsSeed, samplingSeed), dimension);
        }));
    emscripten::function("generateHRGWithGirgs", emscripten::optional_override(
        [](int n,
            double temperature,
            double alpha,
            double averageDegree,
            bool useNetworKitRadius,
            int radiiSeed,
            int anglesSeed,
            int samplingSeed) {
            return toJsGraph(generateHRGWithGirgs(
                n, temperature, alpha, averageDegree, useNetworKitRadius,
                radiiSeed, anglesSeed, samplingSeed));
        }));
}