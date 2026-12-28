import sharp from 'sharp';

const PORTRAIT_ASPECT_THRESHOLD = 1.15;
const THREE_SLICE_ASPECT_THRESHOLD = 1.75;
const TOP_CROP_RATIO = 0.07;
const BOTTOM_CROP_RATIO = 0.05;

const STANDARD_OVERLAP_RATIO = 0.14;
const STANDARD_PORTRAIT_MAX_WIDTH = 1280;
const STANDARD_LANDSCAPE_MAX_SIDE = 1440;
const STANDARD_JPEG_QUALITY = 88;

const HIGH_ACC_SEGMENT_COUNT = 4;
const HIGH_ACC_OVERLAP_RATIO = 0.16;
const HIGH_ACC_PORTRAIT_MAX_WIDTH = 1440;
const HIGH_ACC_LANDSCAPE_MAX_SIDE = 1600;
const HIGH_ACC_JPEG_QUALITY = 92;

const MIN_IMAGE_SIDE = 32;
const MAX_IMAGE_SIDE = 12000;
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_ASPECT_RATIO = 8;
const MAX_SLICE_HEIGHT = 4000;

/**
 * 将单张妮姬截图 Buffer 切分为适合视觉大模型高精度识别的高清 JPEG 切片（纯内存不落盘）。
 *
 * 规则：
 * - 单图最大允许像素收紧至 40_000_000（防止超大分辨率内存炸弹）；
 * - 透传原始上传序号 originalIndex，确保即使部分图片命中缓存，报错与警告仍指示真实原图序号；
 * - 标准模式（highAccuracy=false）：竖屏切 2~3 段（14% 重叠，宽 <= 1280px，quality 88）；横屏最长边 <= 1440px。
 * - 高精度模式（highAccuracy=true）：竖屏切 4 段（16% 重叠，宽 <= 1440px，quality 92）；横屏最长边 <= 1600px。
 *
 * @param {Buffer} buffer
 * @param {object} [options]
 * @param {number} [options.sourceIndex=0]
 * @param {number} [options.originalIndex]
 * @param {boolean} [options.highAccuracy=false]
 * @returns {Promise<Array<object>>}
 */
export async function sliceScreenshotBuffer(buffer, options = {}) {
  const sourceIndex = options.sourceIndex ?? 0;
  const originalIndex = options.originalIndex ?? sourceIndex;
  const highAccuracy = Boolean(options.highAccuracy);
  const displayNo = originalIndex + 1;

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw Object.assign(new Error(`第 ${displayNo} 张图片数据为空，无法解析。`), {
      status: 400,
      code: 'INVALID_IMAGE',
    });
  }

  let rawMeta;
  try {
    rawMeta = await sharp(buffer, { failOn: 'none', limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch (err) {
    if (/pixel limit/i.test(String(err?.message || ''))) {
      throw Object.assign(
        new Error(`第 ${displayNo} 张图片分辨率过大（超过 4000 万像素上限），请拆分或压缩后重试。`),
        { status: 400, code: 'IMAGE_TOO_LARGE_DIMENSIONS' },
      );
    }
    throw Object.assign(new Error(`第 ${displayNo} 张图片无法解码，请确认上传的是有效截图文件。`), {
      status: 400,
      code: 'INVALID_IMAGE',
    });
  }

  if (!rawMeta?.width || !rawMeta?.height) {
    throw Object.assign(new Error(`第 ${displayNo} 张图片尺寸异常，无法处理。`), {
      status: 400,
      code: 'INVALID_IMAGE',
    });
  }

  const rawPixels = rawMeta.width * rawMeta.height;
  const rawMin = Math.min(rawMeta.width, rawMeta.height);
  const rawMax = Math.max(rawMeta.width, rawMeta.height);
  const rawAspect = rawMax / rawMin;

  if (rawMin < MIN_IMAGE_SIDE) {
    throw Object.assign(
      new Error(`第 ${displayNo} 张图片尺寸过小（${rawMeta.width}×${rawMeta.height}），请上传清晰的妮姬列表截图。`),
      { status: 400, code: 'IMAGE_TOO_SMALL' },
    );
  }
  if (rawPixels > MAX_INPUT_PIXELS || rawMax > MAX_IMAGE_SIDE) {
    throw Object.assign(
      new Error(`第 ${displayNo} 张图片分辨率过大（${rawMeta.width}×${rawMeta.height}，超过 4000 万像素上限），请拆分或压缩后重试。`),
      { status: 400, code: 'IMAGE_TOO_LARGE_DIMENSIONS' },
    );
  }
  if (rawAspect > MAX_ASPECT_RATIO) {
    throw Object.assign(
      new Error(
        `第 ${displayNo} 张图片长宽比过于极端（${rawMeta.width}×${rawMeta.height}），请拆分为多张常规手机截图上传。`,
      ),
      { status: 400, code: 'EXTREME_ASPECT_RATIO' },
    );
  }

  let normalizedBuffer;
  let width;
  let height;
  try {
    const { data, info } = await sharp(buffer, { failOn: 'none', limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .toBuffer({ resolveWithObject: true });
    normalizedBuffer = data;
    width = info.width;
    height = info.height;
  } catch {
    throw Object.assign(new Error(`第 ${displayNo} 张图片无法解码或像素超过安全上限，请压缩后重试。`), {
      status: 400,
      code: 'INVALID_IMAGE',
    });
  }

  if (!width || !height || Math.min(width, height) < MIN_IMAGE_SIDE) {
    throw Object.assign(new Error(`第 ${displayNo} 张图片尺寸异常，无法处理。`), {
      status: 400,
      code: 'INVALID_IMAGE',
    });
  }

  const aspectRatio = height / width;
  if (aspectRatio > MAX_ASPECT_RATIO || aspectRatio < 1 / MAX_ASPECT_RATIO) {
    throw Object.assign(
      new Error(
        `第 ${displayNo} 张图片长宽比过于极端（${width}×${height}），请拆分为多张常规手机截图上传。`,
      ),
      { status: 400, code: 'EXTREME_ASPECT_RATIO' },
    );
  }

  const jpegQuality = highAccuracy ? HIGH_ACC_JPEG_QUALITY : STANDARD_JPEG_QUALITY;
  const isPortrait = aspectRatio > PORTRAIT_ASPECT_THRESHOLD;

  if (!isPortrait) {
    const maxSide = highAccuracy ? HIGH_ACC_LANDSCAPE_MAX_SIDE : STANDARD_LANDSCAPE_MAX_SIDE;
    try {
      const { data: outBuf, info } = await sharp(normalizedBuffer)
        .resize({
          width: maxSide,
          height: maxSide,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: jpegQuality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });

      return [
        {
          sourceIndex,
          originalIndex,
          sliceIndex: 0,
          totalSlices: 1,
          mimeType: 'image/jpeg',
          buffer: outBuf,
          base64: outBuf.toString('base64'),
          width: info.width,
          height: info.height,
          cropTop: 0,
          cropHeight: height,
          overlapRatio: 0,
          originalWidth: width,
          originalHeight: height,
          isPortraitSliced: false,
          highAccuracy,
        },
      ];
    } catch {
      throw Object.assign(new Error(`第 ${displayNo} 张图片压缩处理失败，请重新截图后上传。`), {
        status: 400,
        code: 'IMAGE_PROCESS_ERROR',
      });
    }
  }

  const topCrop = Math.round(height * TOP_CROP_RATIO);
  const bottomCrop = Math.round(height * BOTTOM_CROP_RATIO);
  const usableHeight = Math.max(1, height - topCrop - bottomCrop);

  const segmentCount = highAccuracy
    ? HIGH_ACC_SEGMENT_COUNT
    : aspectRatio >= THREE_SLICE_ASPECT_THRESHOLD
      ? 3
      : 2;
  const overlapRatio = highAccuracy ? HIGH_ACC_OVERLAP_RATIO : STANDARD_OVERLAP_RATIO;
  const maxWidth = highAccuracy ? HIGH_ACC_PORTRAIT_MAX_WIDTH : STANDARD_PORTRAIT_MAX_WIDTH;

  const effectiveDivisor = 1 + (segmentCount - 1) * (1 - overlapRatio);
  const sliceHeight = Math.min(usableHeight, Math.ceil(usableHeight / effectiveDivisor));
  const step = Math.max(1, Math.floor(sliceHeight * (1 - overlapRatio)));
  const targetWidth = Math.min(width, maxWidth);
  const estimatedOutHeight = Math.round(sliceHeight * (targetWidth / width));

  if (estimatedOutHeight > MAX_SLICE_HEIGHT) {
    throw Object.assign(
      new Error(
        `第 ${displayNo} 张图片单片高度超过 ${MAX_SLICE_HEIGHT}px 上限，请将超长拼接截图拆分为多张后上传。`,
      ),
      { status: 400, code: 'SLICE_TOO_TALL' },
    );
  }

  const slices = [];
  for (let i = 0; i < segmentCount; i += 1) {
    const isLast = i === segmentCount - 1;
    const rawTop = isLast
      ? Math.max(topCrop, topCrop + usableHeight - sliceHeight)
      : topCrop + i * step;
    const cropTop = Math.min(Math.max(0, rawTop), Math.max(0, height - 1));
    const cropHeight = Math.min(sliceHeight, height - cropTop);

    try {
      const { data: outBuf, info } = await sharp(normalizedBuffer)
        .extract({
          left: 0,
          top: cropTop,
          width,
          height: cropHeight,
        })
        .resize({
          width: targetWidth,
          height: MAX_SLICE_HEIGHT,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: jpegQuality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });

      slices.push({
        sourceIndex,
        originalIndex,
        sliceIndex: i,
        totalSlices: segmentCount,
        mimeType: 'image/jpeg',
        buffer: outBuf,
        base64: outBuf.toString('base64'),
        width: info.width,
        height: info.height,
        cropTop,
        cropHeight,
        overlapRatio,
        originalWidth: width,
        originalHeight: height,
        isPortraitSliced: true,
        highAccuracy,
      });
    } catch {
      throw Object.assign(
        new Error(`第 ${displayNo} 张图片第 ${i + 1} 段切片编码失败，请尝试重新截图后上传。`),
        { status: 400, code: 'IMAGE_PROCESS_ERROR' },
      );
    }
  }

  return slices;
}

/**
 * 批量处理多张上传截图（multer memoryStorage 文件对象、{ buffer, originalIndex } 或 Buffer 数组）。
 *
 * @param {Array<Buffer|{ buffer: Buffer, originalIndex?: number }>} files
 * @param {object} [options]
 * @param {boolean} [options.highAccuracy=false]
 * @returns {Promise<Array<object>>}
 */
export async function sliceScreenshots(files, options = {}) {
  const highAccuracy = Boolean(options.highAccuracy);
  const allSlices = [];
  for (let i = 0; i < files.length; i += 1) {
    const item = files[i];
    const buf = Buffer.isBuffer(item) ? item : item?.buffer;
    const originalIndex =
      !Buffer.isBuffer(item) && Number.isInteger(item?.originalIndex) ? item.originalIndex : i;
    const slices = await sliceScreenshotBuffer(buf, {
      sourceIndex: i,
      originalIndex,
      highAccuracy,
    });
    allSlices.push(...slices);
  }
  return allSlices;
}
