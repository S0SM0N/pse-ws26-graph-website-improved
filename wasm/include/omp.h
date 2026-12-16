#ifndef OMP_H
#define OMP_H

// Dummy-Funktionen, falls girgs OpenMP-Funktionen abfragt
inline int omp_get_thread_num() { return 0; }
inline int omp_get_num_threads() { return 1; }
inline int omp_get_max_threads() { return 1; }
inline void omp_set_num_threads(int) {}
inline int omp_get_num_procs() { return 1; }
inline int omp_in_parallel() { return 0; }

#endif