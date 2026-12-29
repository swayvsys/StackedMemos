/**
 * Safely obtain FileSystem reference across Expo runtime and Node test environments
 */
function getFileSystem() {
  try {
    // 1. Try legacy API which has readAsStringAsync
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const legacy = require('expo-file-system/legacy');
    if (legacy && (legacy.readAsStringAsync || legacy.EncodingType)) {
      return legacy;
    }
  } catch (e) {
    // ignore
  }

  try {
    // 2. Try standard expo-file-system
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-file-system');
  } catch (e) {
    // ignore
  }

  return null;
}

/**
 * Format bytes into human-readable string (B, KB, MB)
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) {
    return '';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Ensures an Android URI has a valid scheme (e.g. prepends 'file://' to plain paths)
 * @param {string} rawUri
 * @returns {string}
 */
export function sanitizeUri(rawUri) {
  if (!rawUri || typeof rawUri !== 'string') return '';
  let uri = rawUri.trim();
  if (!uri) return '';

  // Already has content://, http://, https:// scheme
  if (uri.startsWith('content://') || uri.startsWith('http://') || uri.startsWith('https://')) {
    return uri;
  }

  // Normalisiere file: Schemas zu standardkonformem file:///
  if (uri.startsWith('file:///')) {
    return uri;
  }
  if (uri.startsWith('file://')) {
    return uri.replace(/^file:\/\//, 'file:///');
  }
  if (uri.startsWith('file:/')) {
    return uri.replace(/^file:\/+/, 'file:///');
  }

  // Absoluter Unix/Android Pfad beginnend mit / (file:// + /data/... = file:///data/...)
  if (uri.startsWith('/')) {
    return `file://${uri}`;
  }

  return `file:///${uri}`;
}

/**
 * Robustly resolves or derives a valid MIME type string for a file
 * @param {object|string} file File object or filename
 * @param {string} [fallbackMime]
 * @returns {string}
 */
export function getMimeType(file, fallbackMime) {
  let rawMime = '';
  let candidateName = '';

  if (typeof file === 'string') {
    candidateName = file;
    rawMime = fallbackMime || '';
  } else if (file && typeof file === 'object') {
    rawMime = file.mimeType || file.type || fallbackMime || '';
    candidateName = file.name || file.uri || '';
  }

  // Check if rawMime is a valid non-empty string and not 'null'/'undefined'
  if (
    typeof rawMime === 'string' &&
    rawMime.trim().length > 0 &&
    rawMime.includes('/') &&
    rawMime.toLowerCase() !== 'null' &&
    rawMime.toLowerCase() !== 'undefined'
  ) {
    return rawMime.trim().toLowerCase();
  }

  // Derive from filename or URI extension
  const cleanPath = String(candidateName || '').split('?')[0].split('#')[0];
  const extMatch = cleanPath.match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';

  const mimeMap = {
    // Images
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    heic: 'image/heic',
    heif: 'image/heif',
    ico: 'image/x-icon',
    tiff: 'image/tiff',
    tif: 'image/tiff',

    // Documents
    pdf: 'application/pdf',
    txt: 'text/plain',
    md: 'text/markdown',
    markdown: 'text/markdown',
    json: 'application/json',
    csv: 'text/csv',
    rtf: 'application/rtf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',

    // Videos
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    mkv: 'video/x-matroska',
    mov: 'video/quicktime',
    avi: 'video/x-msvideo',
    webm: 'video/webm',
    '3gp': 'video/3gpp',
    ts: 'video/mp2t',

    // Audio
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    oga: 'audio/ogg',
    opus: 'audio/opus',
    flac: 'audio/flac',
    aac: 'audio/aac',

    // Archives
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar',
    gz: 'application/gzip',
  };

  if (ext && mimeMap[ext]) {
    return mimeMap[ext];
  }

  return 'application/octet-stream';
}

/**
 * Backward compatibility alias for resolveMimeType
 */
export function resolveMimeType(fileName, mimeType) {
  return getMimeType({ name: fileName, mimeType });
}

/**
 * Safely extracts or normalizes a file name
 * @param {string} name
 * @param {string} [uri]
 * @returns {string}
 */
export function sanitizeFileName(name, uri) {
  let fileName = typeof name === 'string' && name.trim().length > 0 ? name.trim() : '';

  if (!fileName && uri) {
    const cleanUri = String(uri).split('?')[0].split('#')[0];
    const segment = cleanUri.split('/').filter(Boolean).pop();
    if (segment) {
      try {
        fileName = decodeURIComponent(segment);
      } catch (e) {
        fileName = segment;
      }
    }
  }

  if (!fileName) {
    fileName = `attachment_${Date.now()}`;
  }

  return fileName;
}

/**
 * Normalizes assets returned from expo-document-picker or expo-image-picker
 * @param {object} pickerResult
 * @returns {Array<{uri: string, name: string, mimeType: string, size: number}>}
 */
export function parsePickedAssets(pickerResult) {
  if (!pickerResult || pickerResult.canceled || !Array.isArray(pickerResult.assets)) {
    return [];
  }

  return pickerResult.assets
    .filter((item) => item && typeof item.uri === 'string' && item.uri.trim().length > 0)
    .map((item) => {
      const uri = sanitizeUri(item.uri);
      const rawName = item.name || item.fileName;
      const name = sanitizeFileName(rawName, uri);
      let mimeType = getMimeType({
        ...item,
        mimeType: item.mimeType,
        type: typeof item.type === 'string' && item.type.includes('/') ? item.type : '',
        name,
        uri,
      });

      if (mimeType === 'application/octet-stream') {
        if (item.type === 'image') mimeType = 'image/jpeg';
        else if (item.type === 'video') mimeType = 'video/mp4';
      }

      const size =
        typeof item.size === 'number' && item.size >= 0
          ? item.size
          : typeof item.fileSize === 'number' && item.fileSize >= 0
          ? item.fileSize
          : 0;

      return {
        uri,
        name,
        mimeType,
        size,
      };
    });
}

/**
 * Copies an attachment into persistent app document storage so it survives
 * cache eviction while waiting in the offline outbox queue.
 * @param {object} asset
 * @returns {Promise<object>}
 */
export async function persistAttachmentLocally(asset) {
  if (!asset || !asset.uri) return asset;
  if (asset.isPersistedOfflineCopy) return asset;

  const fs = getFileSystem();
  if (!fs || !fs.documentDirectory || typeof fs.copyAsync !== 'function') {
    return asset;
  }

  try {
    const dir = `${fs.documentDirectory}offline_attachments/`;
    if (typeof fs.makeDirectoryAsync === 'function') {
      await fs.makeDirectoryAsync(dir, { intermediates: true });
    }
    const cleanName = sanitizeFileName(asset.name, asset.uri).replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    const uniqueSuffix = Math.random().toString(36).slice(2, 7);
    const targetUri = `${dir}${Date.now()}_${uniqueSuffix}_${cleanName}`;
    await fs.copyAsync({ from: sanitizeUri(asset.uri), to: targetUri });

    return {
      ...asset,
      uri: targetUri,
      isPersistedOfflineCopy: true,
    };
  } catch (err) {
    console.warn(
      '[AttachmentHelper] Lokale Offline-Kopie fehlgeschlagen:',
      err?.message || err
    );
    return asset;
  }
}

/**
 * Removes locally persisted offline attachment copies after upload or deletion.
 * @param {Array<object>} attachments
 */
export async function cleanupPersistedAttachments(attachments = []) {
  if (!Array.isArray(attachments) || attachments.length === 0) return;

  const fs = getFileSystem();
  if (!fs || typeof fs.deleteAsync !== 'function') return;

  for (let i = 0; i < attachments.length; i += 1) {
    const att = attachments[i];
    if (att && att.isPersistedOfflineCopy && att.uri) {
      try {
        await fs.deleteAsync(att.uri, { idempotent: true });
      } catch (_err) {
        // Ignore cleanup failures
      }
    }
  }
}

/**
 * Pure function to add newly picked assets to state list, avoiding duplicates by URI
 * @param {Array} currentList
 * @param {Array} newAssets
 * @returns {Array}
 */
export function addAttachmentsToList(currentList = [], newAssets = []) {
  const existingUris = new Set((currentList || []).map((item) => item?.uri));
  const uniqueNew = (newAssets || []).filter(
    (item) => item && item.uri && !existingUris.has(item.uri)
  );
  return [...(currentList || []), ...uniqueNew];
}

/**
 * Pure function to remove an attachment from the list by URI or index
 * @param {Array} currentList
 * @param {string|number} identifier
 * @returns {Array}
 */
export function removeAttachmentFromList(currentList = [], identifier) {
  if (!Array.isArray(currentList)) return [];
  if (typeof identifier === 'number') {
    return currentList.filter((_, idx) => idx !== identifier);
  }
  return currentList.filter((item) => item?.uri !== identifier);
}

/**
 * Builds the exact React Native Android FormData part object:
 * { uri: string, name: string, type: string }
 * Strictly guarantees that neither uri, name nor type are undefined/null.
 * @param {object} asset
 * @returns {{uri: string, name: string, type: string}}
 */
export function buildFormDataFilePart(asset) {
  if (!asset || typeof asset !== 'object') {
    throw new Error('Datei-Objekt darf nicht leer sein');
  }

  const uri = sanitizeUri(asset.uri);
  if (!uri || typeof uri !== 'string') {
    throw new Error('Ungültiger Datei-Pfad (URI fehlt oder ist ungültig)');
  }

  const name = sanitizeFileName(asset.name, uri);
  if (!name || typeof name !== 'string') {
    throw new Error('Ungültiger Dateiname');
  }

  const type = getMimeType({ ...asset, name, uri });
  if (!type || typeof type !== 'string' || !type.includes('/')) {
    throw new Error('Ungültiger MIME-Type');
  }

  return {
    uri,
    name,
    type,
  };
}

/**
 * Builds standard FormData for uploading an attachment
 * @param {{uri: string, name: string, mimeType: string}} asset
 * @returns {FormData}
 */
export function createAttachmentFormData(asset) {
  const formData = new FormData();
  const fileField = buildFormDataFilePart(asset);
  formData.append('file', fileField);
  return formData;
}

/**
 * @deprecated Deaktiviert: Auf Android führen Base64-Konvertierungen von Anhängen
 * zu java.io.IOException und OOM-Crashes. Uploads erfolgen direkt per nativem Stream (FileSystem.uploadAsync).
 */
export async function readFileAsBase64(asset) {
  if (asset && typeof asset.base64 === 'string' && asset.base64.length > 0) {
    return asset.base64;
  }
  throw new Error(
    'readFileAsBase64 ist deaktiviert. Anhänge werden nativ via FileSystem.uploadAsync gestreamt.'
  );
}

/**
 * Builds the JSON payload for creating a memo with linked attachments (26.x) or resources (0.24.x)
 * @param {string} content
 * @param {string} visibility
 * @param {Array<string|number>} resourceIds
 * @param {string} [apiPrefix] '/api' for Memos 26.x+ or '/api/v1' for legacy 0.24.x
 * @returns {{content: string, visibility: string, attachments?: Array<object>, resources?: Array<object>, resourceIdList?: Array<string|number>}}
 */
export function buildMemoPayload(
  content = '',
  visibility = 'PRIVATE',
  resourceIds = [],
  apiPrefix = ''
) {
  const payload = {
    content: String(content || '').trim(),
    visibility: (visibility || 'PRIVATE').toUpperCase(),
  };

  if (Array.isArray(resourceIds) && resourceIds.length > 0) {
    const useAttachments =
      apiPrefix === '/api' ||
      resourceIds.some(
        (id) => typeof id === 'string' && id.startsWith('attachments/')
      );

    if (useAttachments) {
      payload.attachments = resourceIds.map((id) => ({
        name:
          typeof id === 'string' && id.startsWith('attachments/')
            ? id
            : `attachments/${id}`,
      }));
    } else {
      // Both resources array and resourceIdList for maximum compatibility across legacy Memos versions
      payload.resources = resourceIds.map((id) =>
        typeof id === 'string' && id.startsWith('resources/')
          ? { name: id }
          : { name: `resources/${id}` }
      );
      payload.resourceIdList = resourceIds.map((id) =>
        typeof id === 'string' ? id : String(id)
      );
    }
  }

  return payload;
}

/**
 * Uploads a single attachment to Memos instance:
 * - Modern Memos 26.x (`/api`): JSON POST `/api/attachments` with base64 content
 * - Legacy Memos 0.24.x (`/api/v1`): native streaming multipart POST `/api/v1/resources`
 * @param {object} params
 * @param {string} params.baseUrl
 * @param {string} params.token
 * @param {object} params.asset
 * @param {string} [params.apiPrefix]
 * @returns {Promise<string>} Extracted attachment/resource name (e.g. "attachments/xyz" or "resources/xyz")
 */
export async function uploadSingleAttachment({ baseUrl, token, asset, apiPrefix = '' }) {
  const cleanBaseUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
  const cleanToken = String(token || '').trim().replace(/^["']|["']$/g, '');

  if (!cleanBaseUrl) {
    throw new Error('Server-URL fehlt beim Hochladen des Anhangs.');
  }
  if (!cleanToken) {
    throw new Error('Access Token fehlt beim Hochladen des Anhangs.');
  }

  const filePart = buildFormDataFilePart(asset);
  const fileUri = sanitizeUri(filePart.uri);

  const fs = getFileSystem();
  if (!fs) {
    throw new Error('Dateisystem-Modul ist auf diesem Gerät nicht verfügbar.');
  }

  // Modern Memos 26.x+: POST /api/attachments (JSON body with base64 content)
  if (apiPrefix === '/api') {
    if (typeof fs.readAsStringAsync !== 'function') {
      throw new Error('FileSystem.readAsStringAsync ist auf diesem Gerät nicht verfügbar.');
    }

    const base64Encoding = fs.EncodingType?.Base64 || 'base64';
    let base64Content = '';
    try {
      base64Content = await fs.readAsStringAsync(fileUri, {
        encoding: base64Encoding,
      });
    } catch (_directErr) {
      if (typeof fs.copyAsync === 'function' && fs.cacheDirectory) {
        const cleanName = sanitizeFileName(filePart.name, fileUri).replace(
          /[^a-zA-Z0-9._-]/g,
          '_'
        );
        const tempPath = `${fs.cacheDirectory}att_upload_${Date.now()}_${cleanName}`;
        await fs.copyAsync({ from: fileUri, to: tempPath });
        try {
          base64Content = await fs.readAsStringAsync(tempPath, {
            encoding: base64Encoding,
          });
        } finally {
          if (typeof fs.deleteAsync === 'function') {
            fs.deleteAsync(tempPath, { idempotent: true }).catch(() => {});
          }
        }
      } else {
        throw _directErr;
      }
    }

    console.log(`[AttachmentHelper] Starte Upload (${filePart.name}) via POST /api/attachments`);

    const response = await fetch(`${cleanBaseUrl}/api/attachments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${cleanToken}`,
      },
      body: JSON.stringify({
        filename: filePart.name,
        type: filePart.type,
        content: base64Content,
      }),
    });

    if (!response || response.status >= 400) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Upload von "${filePart.name}" fehlgeschlagen (${response?.status || 'Fehler'}): ${errorBody.slice(0, 150)}`
      );
    }

    const responseData = await response.json();
    const rawName =
      responseData?.name ??
      responseData?.attachment?.name ??
      responseData?.id ??
      responseData?.attachment?.id;

    if (rawName === undefined || rawName === null) {
      throw new Error(`Server lieferte keine gültige Anhang-ID für "${filePart.name}".`);
    }

    return typeof rawName === 'string' && rawName.startsWith('attachments/')
      ? rawName
      : `attachments/${rawName}`;
  }

  // Legacy Memos 0.24.x: native streaming multipart upload to /api/v1/resources
  if (typeof fs.uploadAsync !== 'function') {
    throw new Error('FileSystem.uploadAsync ist auf diesem Gerät nicht verfügbar.');
  }

  const endpoint = `${cleanBaseUrl}/api/v1/resources`;

  const uploadType =
    fs.FileSystemUploadType?.MULTIPART ??
    fs.UploadType?.MULTIPART ??
    1;

  console.log(`[AttachmentHelper] Starte nativen Stream-Upload (${filePart.name}) via FileSystem.uploadAsync`);

  const response = await fs.uploadAsync(endpoint, fileUri, {
    fieldName: 'file',
    mimeType: filePart.type,
    httpMethod: 'POST',
    uploadType,
    headers: {
      Authorization: `Bearer ${cleanToken}`,
    },
  });

  if (!response || response.status >= 400) {
    const errorBody = response?.body || '';
    throw new Error(
      `Upload von "${filePart.name}" fehlgeschlagen (${response?.status || 'Fehler'}): ${errorBody.slice(0, 150)}`
    );
  }

  let responseData = {};
  try {
    responseData = JSON.parse(response.body);
  } catch (parseErr) {
    throw new Error(
      `Ungültige Server-Antwort beim Upload von "${filePart.name}": ${String(response?.body || '').slice(0, 100)}`
    );
  }

  const rawId =
    responseData?.name ??
    responseData?.id ??
    responseData?.resource?.name ??
    responseData?.resource?.id;

  if (rawId === undefined || rawId === null) {
    throw new Error(`Server lieferte keine gültige Ressourcen-ID für "${filePart.name}".`);
  }

  return rawId;
}

/**
 * Extracts attachments/resources safely from a memo object (Memos 26.x and 0.24.x)
 * @param {object} memo
 * @returns {Array<object>}
 */
export function extractMemoResources(memo) {
  if (!memo || typeof memo !== 'object') return [];
  if (Array.isArray(memo.attachments) && memo.attachments.length > 0) {
    return memo.attachments;
  }
  if (Array.isArray(memo.raw?.attachments) && memo.raw.attachments.length > 0) {
    return memo.raw.attachments;
  }
  if (Array.isArray(memo.resources) && memo.resources.length > 0) {
    return memo.resources;
  }
  if (Array.isArray(memo.resourceList) && memo.resourceList.length > 0) {
    return memo.resourceList;
  }
  if (Array.isArray(memo.raw?.resources) && memo.raw.resources.length > 0) {
    return memo.raw.resources;
  }
  if (Array.isArray(memo.raw?.resourceList) && memo.raw.resourceList.length > 0) {
    return memo.raw.resourceList;
  }
  return [];
}

/**
 * Builds the URL to access an attachment (26.x) or resource (0.24.x) in Memos
 * Format: ${baseUrl}/file/${name}/${filename}
 * @param {object|string} resource
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function getResourceUrl(resource, baseUrl = '') {
  if (!resource) return '';
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');

  if (typeof resource === 'string') {
    if (resource.startsWith('http://') || resource.startsWith('https://')) return resource;
    if (cleanBase && resource.startsWith('/')) return `${cleanBase}${resource}`;
    return resource;
  }

  if (resource.externalLink) return resource.externalLink;
  if (resource.external_link) return resource.external_link;

  const existingUrl = resource.url || resource.uri || '';
  if (existingUrl) {
    if (existingUrl.startsWith('http://') || existingUrl.startsWith('https://')) {
      return existingUrl;
    }
    if (cleanBase && existingUrl.startsWith('/')) {
      return `${cleanBase}${existingUrl}`;
    }
  }

  const rawName = resource.name || (resource.id ? `resources/${resource.id}` : '');
  if (!rawName) return '';

  const resourcePath =
    rawName.startsWith('attachments/') || rawName.startsWith('resources/')
      ? rawName
      : `resources/${rawName}`;
  const filename = resource.filename ? encodeURIComponent(resource.filename) : '';

  const pathWithFilename = filename ? `${resourcePath}/${filename}` : `${resourcePath}/`;
  return cleanBase ? `${cleanBase}/file/${pathWithFilename}` : `/file/${pathWithFilename}`;
}

/**
 * Generates an authenticated media source object { uri, headers: { Authorization: `Bearer ${token}` } }
 * Supports:
 * - getMediaSource(resource, token)
 * - getMediaSource(resource, baseUrl, token)
 * @param {object|string} resource
 * @param {string} [baseUrlOrToken]
 * @param {string} [maybeToken]
 * @returns {{uri: string, headers: Record<string, string>}}
 */
export function getMediaSource(resource, baseUrlOrToken = '', maybeToken = '') {
  let baseUrl = '';
  let token = '';

  if (maybeToken) {
    baseUrl = baseUrlOrToken;
    token = maybeToken;
  } else if (baseUrlOrToken) {
    if (
      baseUrlOrToken.startsWith('http://') ||
      baseUrlOrToken.startsWith('https://')
    ) {
      baseUrl = baseUrlOrToken;
    } else {
      token = baseUrlOrToken;
    }
  }

  const uri = getResourceUrl(resource, baseUrl);

  let cleanToken = String(token || '').trim().replace(/^["']|["']$/g, '');
  if (cleanToken.toLowerCase().startsWith('bearer ')) {
    cleanToken = cleanToken.slice(7).trim();
  }
  const headers = cleanToken
    ? {
        Authorization: `Bearer ${cleanToken}`,
        Cookie: `memos.access-token=${cleanToken}`,
      }
    : {};

  let finalUri = uri;
  if (
    cleanToken &&
    finalUri &&
    (finalUri.startsWith('http://') || finalUri.startsWith('https://')) &&
    !finalUri.includes('token=') &&
    !finalUri.includes('openapiId=')
  ) {
    const sep = finalUri.includes('?') ? '&' : '?';
    finalUri = `${finalUri}${sep}openapiId=${cleanToken}&token=${cleanToken}`;
  }

  return {
    uri: finalUri,
    headers,
  };
}

/**
 * Classifies resource type: 'image' | 'video' | 'file'
 * @param {object} resource
 * @returns {'image' | 'video' | 'file'}
 */
export function classifyResourceType(resource) {
  if (!resource) return 'file';
  const rawType = String(resource.type || resource.mimeType || '').toLowerCase().trim();
  const filename = String(resource.filename || resource.name || '').toLowerCase().trim();

  if (
    rawType.startsWith('image/') ||
    /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif)$/i.test(filename)
  ) {
    return 'image';
  }

  if (
    rawType.startsWith('video/') ||
    /\.(mp4|mov|m4v|mkv|webm|avi|3gp|wmv)$/i.test(filename)
  ) {
    return 'video';
  }

  return 'file';
}

/**
 * Returns matching UI component identifier: 'Image' | 'Video' | 'FileCard'
 * @param {object} resource
 * @returns {'Image' | 'Video' | 'FileCard'}
 */
export function getUIElementType(resource) {
  const type = classifyResourceType(resource);
  if (type === 'image') return 'Image';
  if (type === 'video') return 'Video';
  return 'FileCard';
}

/**
 * Downloads a file to app cache and triggers native sharing / save dialog via expo-sharing
 * @param {object} params
 * @param {object} params.resource
 * @param {string} [params.baseUrl]
 * @param {string} [params.token]
 * @returns {Promise<string>} Local file URI
 */
export async function downloadAndShareFile({ resource, baseUrl = '', token = '' }) {
  const fs = getFileSystem();
  if (!fs) {
    throw new Error('Dateisystem-Modul nicht verfügbar.');
  }

  let Sharing = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Sharing = require('expo-sharing');
  } catch (e) {
    // Ignorieren falls nicht verfügbar
  }

  const mediaSource = getMediaSource(resource, baseUrl, token);
  if (!mediaSource.uri) {
    throw new Error('Ungültige Download-URL für Ressource.');
  }

  const fileName = sanitizeFileName(resource.filename || resource.name, mediaSource.uri);
  const cacheDir = fs.cacheDirectory || `${fs.documentDirectory || ''}cache/`;
  const safeCacheName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const localUri = `${cacheDir}${Date.now()}_${safeCacheName}`;

  if (typeof fs.downloadAsync === 'function') {
    const downloadResult = await fs.downloadAsync(mediaSource.uri, localUri, {
      headers: mediaSource.headers,
    });

    if (downloadResult && downloadResult.status && downloadResult.status >= 400) {
      throw new Error(`Download fehlgeschlagen (HTTP ${downloadResult.status})`);
    }
  } else {
    throw new Error('Download-Funktion nicht verfügbar.');
  }

  if (Sharing && typeof Sharing.isAvailableAsync === 'function') {
    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable && typeof Sharing.shareAsync === 'function') {
      const mimeType = getMimeType({ name: fileName, mimeType: resource.type || resource.mimeType });
      await Sharing.shareAsync(localUri, {
        mimeType,
        dialogTitle: fileName,
        UTI: mimeType,
      });
    }
  }

  return localUri;
}

/**
 * Builds a collision-resistant, ASCII-safe cache file path for downloaded media previews.
 * @param {object} resource
 * @param {string} [mediaUri]
 * @param {string} [cacheDir]
 * @param {string} [prefixTag]
 * @returns {string}
 */
export function buildSafeMediaCachePath(
  resource,
  mediaUri = '',
  cacheDir = '',
  prefixTag = 'media'
) {
  const safeTag = String(prefixTag || 'media').replace(/[^a-zA-Z0-9_-]/g, '') || 'media';
  const rawUid = String(resource?.name || resource?.id || '');
  const safeUid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const rawFile = sanitizeFileName(resource?.filename || resource?.name, mediaUri);
  const safeFile = rawFile.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prefix = safeUid ? `${safeTag}_${safeUid}_` : `${safeTag}_`;
  return `${cacheDir}${prefix}${safeFile}`;
}

/**
 * Builds a collision-resistant, ASCII-safe cache file path for downloaded image previews.
 * @param {object} resource
 * @param {string} [mediaUri]
 * @param {string} [cacheDir]
 * @returns {string}
 */
export function buildSafeImageCachePath(resource, mediaUri = '', cacheDir = '') {
  return buildSafeMediaCachePath(resource, mediaUri, cacheDir, 'img');
}

/**
 * Downloads an authenticated media file (video/audio/document) into app cache,
 * skipping the download if a non-empty cached copy already exists.
 * @param {object} params
 * @param {object} params.resource
 * @param {string} [params.baseUrl]
 * @param {string} [params.token]
 * @returns {Promise<string>} Local file URI
 */
export async function downloadMediaToCache({ resource, baseUrl = '', token = '' }) {
  const fs = getFileSystem();
  if (!fs) throw new Error('Dateisystem-Modul nicht verfügbar.');

  const mediaSource = getMediaSource(resource, baseUrl, token);
  if (!mediaSource.uri) throw new Error('Ungültige URI für Medium.');

  const cacheDir = fs.cacheDirectory || `${fs.documentDirectory || ''}cache/`;
  const localUri = buildSafeMediaCachePath(resource, mediaSource.uri, cacheDir, 'media');

  if (typeof fs.getInfoAsync === 'function') {
    try {
      const info = await fs.getInfoAsync(localUri);
      if (info && info.exists && typeof info.size === 'number' && info.size > 0) {
        return localUri;
      }
    } catch (_e) {
      // Proceed to download
    }
  }

  if (typeof fs.downloadAsync === 'function') {
    const downloadResult = await fs.downloadAsync(mediaSource.uri, localUri, {
      headers: mediaSource.headers,
    });

    if (downloadResult && downloadResult.status && downloadResult.status >= 400) {
      throw new Error(`Download fehlgeschlagen (HTTP ${downloadResult.status})`);
    }

    return downloadResult?.uri || localUri;
  }

  return mediaSource.uri;
}

/**
 * Downloads an image to local cache without triggering a share sheet
 * Used as automatic fallback if native Image pipeline experiences header issues
 * @param {object} params
 * @param {object} params.resource
 * @param {string} [params.baseUrl]
 * @param {string} [params.token]
 * @returns {Promise<string>} Local file URI
 */
export async function downloadImageToCache({ resource, baseUrl = '', token = '' }) {
  const fs = getFileSystem();
  if (!fs) throw new Error('Dateisystem-Modul nicht verfügbar.');

  const mediaSource = getMediaSource(resource, baseUrl, token);
  if (!mediaSource.uri) throw new Error('Ungültige URI für Bild.');

  const cacheDir = fs.cacheDirectory || `${fs.documentDirectory || ''}cache/`;
  const localUri = buildSafeImageCachePath(resource, mediaSource.uri, cacheDir);

  if (typeof fs.downloadAsync === 'function') {
    const downloadResult = await fs.downloadAsync(mediaSource.uri, localUri, {
      headers: mediaSource.headers,
    });

    if (downloadResult && downloadResult.status && downloadResult.status >= 400) {
      throw new Error(`Download fehlgeschlagen (HTTP ${downloadResult.status})`);
    }

    return downloadResult?.uri || localUri;
  }

  return mediaSource.uri;
}
