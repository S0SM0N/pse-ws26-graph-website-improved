#include <girgs/Generator.h>
#include "Graph_data.h"

/**
 * Generates a GIRG graph with the specified parameters.
 * @param n The number of nodes.
 * @param dimension The dimension of the space.
 * @param powerLawExponent The exponent for the power law distribution.
 * @param alpha The alpha parameter for edge generation.
 * @param averageDegree The desired average degree of the graph.
 * @param weights_seed The seed for generating weights.
 * @param positions_seed The seed for generating positions.
 * @param sampling_seed The seed for edge sampling.
 * @return The generated graph data.
 */
GraphDataGIRG generateGIRGWithGirgs(int n, int dimension, double powerLawExponent, double alpha, double averageDegree, int weights_seed, int positions_seed, int sampling_seed) {
    auto weights = girgs::generateWeights(n, powerLawExponent, weights_seed, false);
    auto scalingFactor = girgs::scaleWeights(weights, averageDegree, dimension, alpha);
    for (auto& w : weights) {
        w *= scalingFactor;
    }
    auto positions = girgs::generatePositions(n, dimension, positions_seed, false);
    auto edges = girgs::generateEdges(weights, positions,  alpha, sampling_seed);
    
    GraphDataGIRG graphData;
    for (const auto& edge : edges) {
        graphData.edges.push_back(edge);
    }
    graphData.weights = weights;
    graphData.positions = positions;

    return graphData;
}