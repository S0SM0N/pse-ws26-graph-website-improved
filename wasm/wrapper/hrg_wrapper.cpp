#include <hypergirgs/Generator.h>
#include "Graph_data.h"

GraphDataHRG generateHRGWithGirgs(int n, double temperature, double alpha, double averageDegree, bool nkr, int radii_seed, int angles_seed, int sampling_seed) {
    double radius;
    if (nkr) {
        radius = hypergirgs::calculateRadiusLikeNetworKit(n, alpha, temperature, averageDegree);
    } else {
        radius = hypergirgs::calculateRadius(n, alpha, temperature, averageDegree);
    }      
    auto sampleRadii = hypergirgs::sampleRadii(n, alpha, radius, radii_seed, false);
    auto sampleAngles = hypergirgs::sampleAngles(n, angles_seed, false);       
    auto edges = hypergirgs::generateEdges(sampleRadii, sampleAngles, temperature, radius, sampling_seed);

    
    GraphDataHRG graphData;
    for (const auto& edge : edges) {
        graphData.edges.push_back(edge);
    }
    graphData.radii = sampleRadii;
    graphData.angles = sampleAngles;

    return graphData;
}