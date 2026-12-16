cmake_minimum_required(VERSION 3.28)
project(graph_wasm CXX)

list(PREPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include_directories(${CMAKE_CURRENT_SOURCE_DIR}/include)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
add_compile_options(-Wno-c++11-narrowing)

# GIRGs-Target
add_subdirectory(girgs EXCLUDE_FROM_ALL)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(girgs_wasm
    omp_stubs.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/wrapper/girg_wrapper.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/wrapper/hrg_wrapper.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/wrapper/bindings.cpp)
target_link_libraries(girgs_wasm PRIVATE girgs hypergirgs)

set_target_properties(girgs_wasm PROPERTIES
    OUTPUT_NAME girgs
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/../src/lib/wasm)

target_link_options(girgs_wasm PRIVATE
    --bind
    -sMODULARIZE=1
    -sEXPORT_ES6=1
    -sALLOW_MEMORY_GROWTH=1
    -sENVIRONMENT=web
    --emit-tsd=${CMAKE_SOURCE_DIR}/../src/lib/wasm/girgs.d.ts)

# WEmbed-Target
set(WEMBED_USE_SPRK OFF CACHE BOOL "" FORCE)
set(WEMBED_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(WEMBED_BUILD_PYTHON OFF CACHE BOOL "" FORCE)

# Saubere Arbeitskopie im build/-Ordner anlegen, damit das Git-Submodul unverändert bleibt
set(WEMBED_PATCHED_DIR "${CMAKE_CURRENT_BINARY_DIR}/wembed_src")
file(COPY "${CMAKE_CURRENT_SOURCE_DIR}/wembed/"
     DESTINATION "${WEMBED_PATCHED_DIR}"
     PATTERN ".git" EXCLUDE)

# Clang-Kompatibilitätsfix (fehlendes 'template'-Schlüsselwort in C++20) nur in der Kopie anwenden
set(DVEC_HEADER "${WEMBED_PATCHED_DIR}/src/embeddingLib/include/dVec/DVec.hpp")
file(READ "${DVEC_HEADER}" DVEC_ORIGINAL)
string(REPLACE
    "using Buffer = typename Inner::BufferType<N_SLOTS>;"
    "using Buffer = typename Inner::template BufferType<N_SLOTS>;"
    DVEC_PATCHED "${DVEC_ORIGINAL}")
if(NOT DVEC_ORIGINAL STREQUAL DVEC_PATCHED)
    file(WRITE "${DVEC_HEADER}" "${DVEC_PATCHED}")
endif()

add_subdirectory("${WEMBED_PATCHED_DIR}" "${CMAKE_CURRENT_BINARY_DIR}/wembed_build" EXCLUDE_FROM_ALL)

add_executable(wembed_wasm
    omp_stubs.cpp
    ${CMAKE_CURRENT_SOURCE_DIR}/wrapper/wembed_wrapper.cpp)
target_compile_features(wembed_wasm PRIVATE cxx_std_20)
target_link_libraries(wembed_wasm PRIVATE wembed) # Target-Name prüfen wir gleich

set_target_properties(wembed_wasm PROPERTIES
    OUTPUT_NAME wembed
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/../src/lib/wasm)

target_link_options(wembed_wasm PRIVATE
    --bind
    -sMODULARIZE=1
    -sEXPORT_ES6=1
    -sEXPORT_NAME=createWEmbedModule
    -sALLOW_MEMORY_GROWTH=1
    -sENVIRONMENT=web
    --emit-tsd=${CMAKE_SOURCE_DIR}/../src/lib/wasm/wembed.d.ts)