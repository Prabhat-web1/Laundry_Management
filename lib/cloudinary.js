import crypto from "node:crypto";

function requiredStorageConfig() {
  const config = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  };
  if (!config.cloudName || !config.apiKey || !config.apiSecret) {
    const error = new Error("Cloud image storage is not configured.");
    error.code = "PHOTO_STORAGE_NOT_CONFIGURED";
    throw error;
  }
  return config;
}

export async function uploadPhotoToCloudinary(file, { folder, publicId }) {
  const { cloudName, apiKey, apiSecret } = requiredStorageConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}`;
  const signature = crypto.createHash("sha1").update(`${signatureBase}${apiSecret}`).digest("hex");
  const form = new FormData();
  const dataUri = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  form.append("file", dataUri);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("public_id", publicId);
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: form });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.secure_url) {
    const error = new Error(payload.error?.message || "Cloud photo upload failed.");
    error.code = "PHOTO_STORAGE_UPLOAD_FAILED";
    throw error;
  }
  return { url: payload.secure_url, publicId: payload.public_id || publicId };
}
