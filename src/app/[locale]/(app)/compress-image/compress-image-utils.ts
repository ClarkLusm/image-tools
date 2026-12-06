export const COMPRESS_ACCEPT: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
};

export const SUPPORTED_COMPRESS_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
];

export const NO_IMAGE_PREVIEW_URL = "/no-image.svg";
export const COMPRESS_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const COMPRESS_MAX_TOTAL_SIZE_BYTES = 50 * 1024 * 1024;
export const COMPRESS_API_BATCH_UPLOAD_LIMIT = 20;

export type PreviewSource = "local" | "fallback";

export type FileJob = {
  id: string;
  file: File;
  status: "pending" | "processing" | "done" | "failed";
  progress: number;
  blob?: Blob;
  downloadUrl?: string;
  error?: string;
  previewUrl: string;
  previewSource: PreviewSource;
  appliedQuality?: number;
  retryable?: boolean;
};

export const COMPRESSION_PROFILES = [
  {
    id: "balanced",
    label: "Balanced",
    description: "Better quality for most uploads",
    quality: 82,
  },
  {
    id: "smaller",
    label: "Smaller File",
    description: "More aggressive size reduction",
    quality: 68,
  },
] as const;

export type CompressionProfile = (typeof COMPRESSION_PROFILES)[number]["id"];

export function createJobId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `job-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPendingJob(
  file: File,
  previewUrl: string,
  previewSource: PreviewSource,
): FileJob {
  return {
    id: createJobId(),
    file,
    status: "pending",
    progress: 0,
    previewUrl,
    previewSource,
  };
}

export function isSupportedCompressFile(file: File) {
  const mimeType = file.type.toLowerCase();

  if (mimeType && mimeType in COMPRESS_ACCEPT) {
    return true;
  }

  const lowerName = file.name.toLowerCase();
  return SUPPORTED_COMPRESS_EXTENSIONS.some((extension) =>
    lowerName.endsWith(extension),
  );
}

export async function canDecodeImageFile(file: File, objectUrl: string) {
  if (typeof window === "undefined") {
    return true;
  }

  if ("createImageBitmap" in window) {
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      return true;
    } catch {
      // Fall back to HTMLImageElement decode below for broader browser support.
    }
  }

  return new Promise<boolean>((resolve) => {
    const image = new Image();
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
    };

    image.onload = () => {
      cleanup();
      resolve(true);
    };

    image.onerror = () => {
      cleanup();
      resolve(false);
    };

    image.src = objectUrl;
  });
}

export function computeAggregateStats(jobs: FileJob[]) {
  const completed = jobs.filter((job) => job.blob);
  if (completed.length === 0) {
    return {
      originalBytes: 0,
      compressedBytes: 0,
      savedBytes: 0,
      savingsPercent: 0,
    };
  }

  const original = completed.reduce((sum, job) => sum + job.file.size, 0);
  const compressed = completed.reduce(
    (sum, job) => sum + (job.blob?.size ?? 0),
    0,
  );
  const savedBytes = original - compressed;

  if (!original) {
    return {
      originalBytes: original,
      compressedBytes: compressed,
      savedBytes,
      savingsPercent: 0,
    };
  }

  const rawPercent = (savedBytes / original) * 100;

  return {
    originalBytes: original,
    compressedBytes: compressed,
    savedBytes,
    savingsPercent: compressed > 0 ? Math.min(99.9, rawPercent) : 100,
  };
}

export function computeOverallProgress(jobs: FileJob[]) {
  if (!jobs.length) return 0;

  return Math.round(
    jobs.reduce((sum, job) => {
      if (job.status === "done" || job.status === "failed") {
        return sum + 100;
      }

      if (job.status === "processing") {
        return sum + job.progress;
      }

      return sum;
    }, 0) / jobs.length,
  );
}
