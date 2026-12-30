#define STB_IMAGE_IMPLEMENTATION
#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb/stb_image.h"
#include "stb/stb_image_write.h"
#include "image_native.h"

unsigned char *koko_decode_image(const unsigned char *data, int len, int *width, int *height) {
    int channels = 0;
    return stbi_load_from_memory(data, len, width, height, &channels, 3);
}

void koko_free_image(unsigned char *data) {
    stbi_image_free(data);
}

unsigned char *koko_encode_png(const unsigned char *rgb, int width, int height, int *len) {
    return stbi_write_png_to_mem(rgb, width * 3, width, height, 3, len);
}

void koko_free_encoded(unsigned char *data) {
    STBIW_FREE(data);
}
