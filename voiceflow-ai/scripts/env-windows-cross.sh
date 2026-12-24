# Source this before cross-compiling for Windows from Linux.
_here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export CFLAGS_x86_64_pc_windows_gnu="-include $_here/mingw-compat/power_throttling.h"
export CMAKE_PROJECT_ggml_INCLUDE="$_here/mingw-compat/ggml_lib_prefix.cmake"
export CARGO_BUILD_TARGET=x86_64-pc-windows-gnu
