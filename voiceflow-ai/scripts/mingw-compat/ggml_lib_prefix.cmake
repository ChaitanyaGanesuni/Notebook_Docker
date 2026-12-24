# ggml names its Windows libraries "ggml.a". The GNU linker looks for "libggml.a".
cmake_language(DEFER CALL set_target_properties ggml ggml-base ggml-cpu PROPERTIES PREFIX "lib")
