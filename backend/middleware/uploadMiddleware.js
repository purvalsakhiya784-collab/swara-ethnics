const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { cloudinary, ensureCloudinaryConfig } = require('../config/cloudinary');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_MIME_TYPES.has(file.mimetype) && (!ext || ALLOWED_EXTENSIONS.has(ext))) {
    cb(null, true);
  } else {
    const err = new Error('Only JPG, JPEG, PNG, and WEBP image files are allowed');
    err.statusCode = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});

const ALLOWED_REEL_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const uploadReel = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (ALLOWED_REEL_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      const err = new Error('Only MP4, WEBM, MOV videos and JPG, PNG, WEBP thumbnails are allowed');
      err.statusCode = 400;
      cb(err, false);
    }
  },
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
});

const uploadReelFile = async (file, resourceType = 'auto') => {
  if (!file) return null;
  if (ensureCloudinaryConfig()) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'swara-ethnics/reels', resource_type: resourceType },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
          });
        }
      );
      stream.end(file.buffer);
    });
  }
  const saved = await saveBufferLocally(file);
  return { url: saved.url, public_id: saved.public_id };
};

const uploadBufferToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'swara-ethnics/products', resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url: result.secure_url,
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      }
    );
    stream.end(buffer);
  });

const saveBufferLocally = async (file) => {
  const ext = path.extname(file.originalname || '') || '.jpg';
  const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const fullPath = path.join(uploadDir, safeName);
  await fs.promises.writeFile(fullPath, file.buffer);
  const url = `/uploads/${safeName}`;
  return {
    url,
    secure_url: url,
    public_id: `local:${safeName}`,
  };
};

const uploadProductImages = async (files, req) => {
  if (!files || files.length === 0) return [];
  if (ensureCloudinaryConfig()) {
    return Promise.all(files.map((file) => uploadBufferToCloudinary(file.buffer)));
  }
  return Promise.all(files.map((file) => saveBufferLocally(file, req)));
};

const deleteProductImage = async (publicId, resourceType = 'image') => {
  if (!publicId) return { result: 'ignored' };
  if (publicId.startsWith('local:')) {
    const filename = publicId.replace('local:', '');
    const fullPath = path.join(uploadDir, filename);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath).catch(() => {});
    }
    return { result: 'ok' };
  }
  if (ensureCloudinaryConfig()) {
    return cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  }
  return { result: 'skipped' };
};

module.exports = { upload, uploadReel, uploadReelFile, uploadProductImages, deleteProductImage };
