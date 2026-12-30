#ifndef KOKOW_IMAGE_NATIVE_H
#define KOKOW_IMAGE_NATIVE_H

#include <stddef.h>

unsigned char *koko_decode_image(const unsigned char *data, int len, int *width, int *height);
void koko_free_image(unsigned char *data);
unsigned char *koko_encode_png(const unsigned char *rgb, int width, int height, int *len);
void koko_free_encoded(unsigned char *data);

#endif
