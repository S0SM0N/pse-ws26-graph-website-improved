# Dummy-Modul, das CMake vorgibt, dass OpenMP da ist
set(OpenMP_FOUND TRUE)
set(OpenMP_C_FOUND TRUE)
set(OpenMP_CXX_FOUND TRUE)
set(OpenMP_C_FLAGS "")
set(OpenMP_CXX_FLAGS "")

if(NOT TARGET OpenMP::OpenMP_C)
    add_library(OpenMP::OpenMP_C INTERFACE IMPORTED)
endif()

if(NOT TARGET OpenMP::OpenMP_CXX)
    add_library(OpenMP::OpenMP_CXX INTERFACE IMPORTED)
endif()