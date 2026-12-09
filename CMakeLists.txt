cmake_minimum_required(VERSION 3.15)
project(Stockfish11Tactical LANGUAGES CXX)

# The original Stockfish 11 build also supports Make; CMake provides a native
# MSVC build for the Windows GitHub Actions artifact.
file(GLOB ENGINE_SOURCES CONFIGURE_DEPENDS
     "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp"
     "${CMAKE_CURRENT_SOURCE_DIR}/src/syzygy/*.cpp")
find_package(Threads REQUIRED)

function(configure_stockfish_target target)
    target_compile_features(${target} PRIVATE cxx_std_11)
    set_target_properties(${target} PROPERTIES CXX_EXTENSIONS OFF)
    target_include_directories(${target} PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/src")
    if(CMAKE_SIZEOF_VOID_P EQUAL 8 AND NOT MSVC)
        target_compile_definitions(${target} PRIVATE IS_64BIT)
    endif()
    target_link_libraries(${target} PRIVATE Threads::Threads)
    if(MSVC)
        # Bundle the runtime so the exe does not require a separate VC++ installer.
        set_property(TARGET ${target} PROPERTY MSVC_RUNTIME_LIBRARY
                     "MultiThreaded$<$<CONFIG:Debug>:Debug>")
        # The tactical search can be deeper than the Windows default stack allows.
        target_link_options(${target} PRIVATE "/STACK:8388608")
    endif()
endfunction()

add_executable(stockfish ${ENGINE_SOURCES})
configure_stockfish_target(stockfish)

option(STOCKFISH_BUILD_TESTS "Build the policy and tuning test executables" OFF)
if(STOCKFISH_BUILD_TESTS)
    list(REMOVE_ITEM ENGINE_SOURCES "${CMAKE_CURRENT_SOURCE_DIR}/src/main.cpp")
    add_executable(stockfish_tuning_test tests/tuning_snapshot_test.cc ${ENGINE_SOURCES})
    configure_stockfish_target(stockfish_tuning_test)
    add_executable(stockfish_policy_test tests/tactical_style_test.cc ${ENGINE_SOURCES})
    configure_stockfish_target(stockfish_policy_test)
endif()
