#ifndef KOKOW_ORT_NATIVE_H
#define KOKOW_ORT_NATIVE_H

#include <stddef.h>

typedef struct KokoOrtModel KokoOrtModel;

KokoOrtModel *koko_ort_create(const char *model_path);
void koko_ort_destroy(KokoOrtModel *model);
const char *koko_ort_last_error(void);

int koko_ort_detect(
    KokoOrtModel *model,
    const float *input,
    float *blocks,
    size_t blocks_capacity,
    size_t *blocks_written,
    float *seg,
    size_t seg_capacity,
    size_t *seg_written
);

int koko_ort_inpaint(
    KokoOrtModel *model,
    const float *image,
    const float *mask,
    float *output,
    size_t output_capacity
);

#endif
