#include "ort_native.h"

#include <windows.h>
#include <stdlib.h>
#include <string.h>
#include "onnxruntime_c_api.h"

struct KokoOrtModel {
    const OrtApi *api;
    OrtEnv *env;
    OrtSession *session;
    OrtMemoryInfo *memory;
    int kind;
};

static char g_last_error[2048];

static void set_error(const char *message) {
    if (!message) message = "unknown ONNX Runtime error";
    strncpy(g_last_error, message, sizeof(g_last_error) - 1);
    g_last_error[sizeof(g_last_error) - 1] = '\0';
}

static int check_status(const OrtApi *api, OrtStatus *status) {
    if (!status) return 1;
    set_error(api->GetErrorMessage(status));
    api->ReleaseStatus(status);
    return 0;
}

static wchar_t *to_wide(const char *path) {
    int length = MultiByteToWideChar(CP_UTF8, 0, path, -1, NULL, 0);
    if (length <= 0) return NULL;
    wchar_t *wide = (wchar_t *)malloc((size_t)length * sizeof(wchar_t));
    if (!wide) return NULL;
    if (!MultiByteToWideChar(CP_UTF8, 0, path, -1, wide, length)) {
        free(wide);
        return NULL;
    }
    return wide;
}

KokoOrtModel *koko_ort_create(const char *model_path) {
    const OrtApiBase *base = OrtGetApiBase();
    const OrtApi *api = base->GetApi(ORT_API_VERSION);
    if (!api) {
        set_error("ONNX Runtime API version is unavailable");
        return NULL;
    }

    KokoOrtModel *model = (KokoOrtModel *)calloc(1, sizeof(KokoOrtModel));
    if (!model) {
        set_error("out of memory creating ONNX model");
        return NULL;
    }
    model->api = api;

    if (!check_status(api, api->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "kokow-image-worker", &model->env))) goto fail;

    OrtSessionOptions *options = NULL;
    if (!check_status(api, api->CreateSessionOptions(&options))) goto fail;
    /* Eight threads without busy waiting: as fast as one per core here, for
       well under half the CPU time. */
    if (!check_status(api, api->SetIntraOpNumThreads(options, 8)) ||
        !check_status(api, api->AddSessionConfigEntry(options, "session.intra_op.allow_spinning", "0"))) {
        api->ReleaseSessionOptions(options);
        goto fail;
    }

    wchar_t *wide_path = to_wide(model_path);
    if (!wide_path) {
        set_error("could not convert ONNX model path to UTF-16");
        api->ReleaseSessionOptions(options);
        goto fail;
    }
    OrtStatus *status = api->CreateSession(model->env, wide_path, options, &model->session);
    free(wide_path);
    api->ReleaseSessionOptions(options);
    if (!check_status(api, status)) goto fail;
    if (!check_status(api, api->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &model->memory))) goto fail;
    return model;

fail:
    koko_ort_destroy(model);
    return NULL;
}

void koko_ort_destroy(KokoOrtModel *model) {
    if (!model) return;
    if (model->memory) model->api->ReleaseMemoryInfo(model->memory);
    if (model->session) model->api->ReleaseSession(model->session);
    if (model->env) model->api->ReleaseEnv(model->env);
    free(model);
}

const char *koko_ort_last_error(void) {
    return g_last_error;
}

int koko_ort_detect(
    KokoOrtModel *model,
    const float *input,
    float *blocks,
    size_t blocks_capacity,
    size_t *blocks_written,
    float *seg,
    size_t seg_capacity,
    size_t *seg_written
) {
    const OrtApi *api = model->api;
    const int64_t shape[4] = {1, 3, 1024, 1024};
    OrtValue *input_value = NULL;
    OrtValue *outputs[2] = {NULL, NULL};
    const char *input_names[1] = {"images"};
    const char *output_names[2] = {"blk", "seg"};
    void *block_data = NULL;
    void *seg_data = NULL;
    int ok = 0;

    if (!check_status(api, api->CreateTensorWithDataAsOrtValue(
        model->memory, (void *)input, sizeof(float) * 3u * 1024u * 1024u,
        shape, 4, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &input_value))) goto done;
    if (!check_status(api, api->Run(model->session, NULL, input_names, (const OrtValue *const *)&input_value, 1,
                                    output_names, 2, outputs))) goto done;
    if (!check_status(api, api->GetTensorMutableData(outputs[0], &block_data))) goto done;
    if (!check_status(api, api->GetTensorMutableData(outputs[1], &seg_data))) goto done;
    const size_t block_count = 64512u * 7u;
    const size_t seg_count = 1024u * 1024u;
    if (blocks_capacity < block_count || seg_capacity < seg_count) {
        set_error("output buffer too small for detector model");
        goto done;
    }
    memcpy(blocks, block_data, block_count * sizeof(float));
    memcpy(seg, seg_data, seg_count * sizeof(float));
    *blocks_written = block_count;
    *seg_written = seg_count;
    ok = 1;

done:
    if (outputs[1]) api->ReleaseValue(outputs[1]);
    if (outputs[0]) api->ReleaseValue(outputs[0]);
    if (input_value) api->ReleaseValue(input_value);
    return ok;
}

int koko_ort_inpaint(
    KokoOrtModel *model,
    const float *image,
    const float *mask,
    float *output,
    size_t output_capacity
) {
    const OrtApi *api = model->api;
    const int64_t image_shape[4] = {1, 3, 512, 512};
    const int64_t mask_shape[4] = {1, 1, 512, 512};
    OrtValue *image_value = NULL;
    OrtValue *mask_value = NULL;
    OrtValue *outputs[1] = {NULL};
    const char *input_names[2] = {"image", "mask"};
    const char *output_names[1] = {"output"};
    void *output_data = NULL;
    int ok = 0;

    if (output_capacity < 3u * 512u * 512u) {
        set_error("output buffer too small for inpainting model");
        goto done;
    }
    if (!check_status(api, api->CreateTensorWithDataAsOrtValue(
        model->memory, (void *)image, sizeof(float) * 3u * 512u * 512u,
        image_shape, 4, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &image_value))) goto done;
    if (!check_status(api, api->CreateTensorWithDataAsOrtValue(
        model->memory, (void *)mask, sizeof(float) * 512u * 512u,
        mask_shape, 4, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &mask_value))) goto done;
    const OrtValue *inputs[2] = {image_value, mask_value};
    if (!check_status(api, api->Run(model->session, NULL, input_names, inputs, 2, output_names, 1, outputs))) goto done;
    if (!check_status(api, api->GetTensorMutableData(outputs[0], &output_data))) goto done;
    memcpy(output, output_data, sizeof(float) * 3u * 512u * 512u);
    ok = 1;

done:
    if (outputs[0]) api->ReleaseValue(outputs[0]);
    if (mask_value) api->ReleaseValue(mask_value);
    if (image_value) api->ReleaseValue(image_value);
    return ok;
}
