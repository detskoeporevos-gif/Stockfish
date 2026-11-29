cmake_minimum_required(VERSION 3.15)
project(Stockfish11Tactical LANGUAGES CXX)

# The original Stockfish 11 build also supports Make; CMake provides a native
# MSVC build for the Windows GitHub Actions artifact.
file(GLOB ENGINE_SOURCES CONFIGURE_DEPENDS
     "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp"
     "${CMAKE_CURRENT_SOURCE_DIR}/src/syzygy/*.cpp")
add_executable(stockfish ${ENGINE_SOURCES})

target_compile_features(stockfish PRIVATE cxx_std_11)
set_target_properties(stockfish PROPERTIES CXX_EXTENSIONS OFF)

# types.h sets IS_64BIT itself for 64-bit MSVC builds.
if(CMAKE_SIZEOF_VOID_P EQUAL 8 AND NOT MSVC)
    target_compile_definitions(stockfish PRIVATE IS_64BIT)
endif()

find_package(Threads REQUIRED)
target_link_libraries(stockfish PRIVATE Threads::Threads)

if(MSVC)
    # Bundle the runtime so the exe does not require a separate VC++ installer.
    set_property(TARGET stockfish PROPERTY MSVC_RUNTIME_LIBRARY
                 "MultiThreaded$<$<CONFIG:Debug>:Debug>")
    # The tactical search can be deeper than the Windows default stack allows.
    target_link_options(stockfish PRIVATE "/STACK:8388608")
endif()
