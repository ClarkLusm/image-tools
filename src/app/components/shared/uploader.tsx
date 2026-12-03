"use client";

// The visible picker must be interactive as soon as its client component hydrates.
// Avoid the previous priming shell, which consumed the first click.
export { UploaderCore as Uploader } from "./uploader-core";
