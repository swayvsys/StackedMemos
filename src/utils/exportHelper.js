/**
 * Markdown & JSON export builders + Android Share-Sheet exporter.
 */

function selectMemosForExport(memos = [], includeArchived = false) {
  return (Array.isArray(memos) ? memos : []).filter((m) => {
    if (!m) return false;
    if (!includeArchived && m.rowStatus === 'ARCHIVED') return false;
    return true;
  });
}

function formatIsoOrFallback(memo) {
  const raw = memo.createTime || memo.displayTime || memo.timestamp;
  if (!raw) return 'Unbekanntes Datum';
  const d = typeof raw === 'number' ? new Date(raw < 1e10 ? raw * 1000 : raw) : new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  return d.toISOString();
}

export function buildMarkdownExport(
  memos = [],
  { includeArchived = false, username = '' } = {}
) {
  const selected = selectMemosForExport(memos, includeArchived);
  const exportedAt = new Date().toISOString();
  const lines = [
    '# Memos Export',
    '',
    `- Exportiert am: ${exportedAt}`,
    username ? `- Benutzer: ${username}` : null,
    `- Anzahl: ${selected.length}`,
    `- Inkl. archiviert: ${includeArchived ? 'Ja' : 'Nein'}`,
    '',
    '---',
    '',
  ].filter((l) => l !== null);

  selected.forEach((memo) => {
    const statusLabel = memo.rowStatus === 'ARCHIVED' ? ' • ARCHIVIERT' : '';
    const visLabel = String(memo.visibility || 'PRIVATE').toUpperCase();
    lines.push(`## ${formatIsoOrFallback(memo)} (${visLabel}${statusLabel})`);
    lines.push('');
    lines.push(String(memo.content || '').trim() || '*(Kein Text)*');
    const resources = Array.isArray(memo.resources)
      ? memo.resources
      : Array.isArray(memo.attachments)
      ? memo.attachments
      : [];
    if (resources.length > 0) {
      lines.push('');
      lines.push('**Anhänge:**');
      resources.forEach((r) => {
        lines.push(`- ${r.filename || r.name || 'Anhang'}`);
      });
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  });

  return lines.join('\n').trim() + '\n';
}

export function buildJsonExport(
  memos = [],
  { includeArchived = false, username = '', serverUrl = '' } = {}
) {
  const selected = selectMemosForExport(memos, includeArchived);
  const payload = {
    exportedAt: new Date().toISOString(),
    serverUrl: serverUrl || undefined,
    username: username || undefined,
    includeArchived: Boolean(includeArchived),
    count: selected.length,
    memos: selected.map((m) => ({
      name: m.name || (m.id ? `memos/${m.id}` : ''),
      content: String(m.content || ''),
      visibility: String(m.visibility || 'PRIVATE').toUpperCase(),
      rowStatus: m.rowStatus || 'NORMAL',
      createTime: m.createTime || null,
      updateTime: m.updateTime || null,
      resources: (Array.isArray(m.resources) ? m.resources : []).map((r) => ({
        name: r.name || '',
        filename: r.filename || '',
        type: r.type || '',
        size: Number(r.size || 0),
        url: r.url || '',
      })),
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export async function exportMemosToShareSheet({
  memos = [],
  format = 'markdown',
  includeArchived = false,
  username = '',
  serverUrl = '',
}) {
  const FileSystemLegacy = require('expo-file-system/legacy');
  const FileSystem =
    FileSystemLegacy && FileSystemLegacy.writeAsStringAsync
      ? FileSystemLegacy
      : require('expo-file-system');
  const Sharing = require('expo-sharing');

  const isJson = format === 'json';
  const ext = isJson ? 'json' : 'md';
  const mimeType = isJson ? 'application/json' : 'text/markdown';
  const content = isJson
    ? buildJsonExport(memos, { includeArchived, username, serverUrl })
    : buildMarkdownExport(memos, { includeArchived, username });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `memos-export-${dateStamp}.${ext}`;
  const cacheDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!cacheDir) {
    throw new Error('Lokales Cache-Verzeichnis nicht verfügbar.');
  }

  const fileUri = `${cacheDir}${cacheDir.endsWith('/') ? '' : '/'}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, content, {
    encoding: FileSystem.EncodingType?.UTF8 || 'utf8',
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Die Android-Teilen-Funktion ist auf diesem Gerät nicht verfügbar.');
  }

  await Sharing.shareAsync(fileUri, {
    mimeType,
    dialogTitle: `Memos als ${ext.toUpperCase()} exportieren`,
    UTI: isJson ? 'public.json' : 'net.daringfireball.markdown',
  });

  return { fileUri, filename, bytes: content.length };
}
