#pragma once

#include <vector>

struct GraphDataGIRG {
    std::vector<std::pair<int, int>> edges;
    std::vector<double> weights;
    std::vector<std::vector<double>> positions;
};

struct GraphDataHRG {
    std::vector<std::pair<int, int>> edges;
    std::vector<double> radii;
    std::vector<double> angles;
};

GraphDataGIRG generateGIRGWithGirgs(int n, int dimension, double powerLawExponent, double alpha, double averageDegree, int weights_seed, int positions_seed, int sampling_seed);

GraphDataHRG generateHRGWithGirgs(int n, double temperature, double alpha, double averageDegree, bool nkr, int radii_seed, int angles_seed, int sampling_seed);

