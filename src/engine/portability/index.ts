import { kindCardFace } from './cardFaces'
import fs from 'node:fs'
import path from 'node:path'
import type { CarryAbout } from '@shared/carry'
import {
  sanitizeFileName,
  type KindPortabilityOption,
  type PortableConflictResolution,
  type PortableEntryRecord,
  type PortableExportItemSpec,
  type PortableExportRequest,
  type PortableExportResult,
  type PortableImportEntryResult,
  type PortableImportRequest,
  type PortableImportResult,
  type PortablePeekItem,
  type PortablePeekResult,
  type PortableSource
} from '@shared/portability'
import { data } from '../data/hub'
import { secure } from '../util/secure'
import { writeUserFile } from '../util/fs'
import { USER, kindNamed, type Kind } from '../library/kinds'
import { decodeKindBundle } from './kindBundle'
import { resolveIncludes } from '../library/includes'
import { assetsIn, freeName, swapAssets } from '../library/packing'
import { fileArrived, freshFiles } from '../data/filing'
import { placeIn } from '../data/placement'
import { isPng } from '../carry/png'
import {
  decodeBundleArchive,
  decodeCardPng,
  decodeJsonEnvelope,
  encodeBundleArchive,
  encodeCardPng,
  encodeJsonExport,
  isPortableJsonEnvelope,
  peekBundleArchive,
  peekCardPng,
  peekJsonEnvelope,
  type DecodedPayload,
  type LooseFile,
  type PeekHeader
} from './codec'
import { buildCarryAbout, collectPortableBundle, estimatePortableBundle, isPortableKind } from './pack'
import { readPortabilityPrefs } from './prefs'
import { ImportPlace, folderName, usersOf } from './placement'
import { looseFiles } from './loose'
import { tags as tagStore } from '../library/tags'
import { fileKind, folderKind } from '../library/defs/content'
import { scanPersonaTextForTier2 } from '../safety/weaverCare'

export interface PortableKindSummary {
  kind: string
  label: string
  plural: string
  face : string | undefined
  exportable: boolean
  importable: boolean
  preferBundle: boolean
  bundleNote: string | null
  options: KindPortabilityOption[]
  defaultFace: string | null
  entries: { id: string; title: string; summary: string; face: string | null }[]
}

export function portabilityDescribeKind(kindName: string): PortableKindSummary {
  const k = kindNamed(kindName)
  if (!k) throw new Error(`Unknown kind "${kindName}".`)
  const hits = (k.exportEntries ? k.exportEntries() : k.search('', 10_000, USER)).filter((h) => !k.isGenerated?.(h.id))
  return {
    kind: k.kind,
    label: k.label,
    plural: k.plural,
    face : k.cardFace,
    exportable: k.exportable && k.portability?.canExport !== false,
    importable: isPortableKind(k),
    preferBundle: Boolean(k.portability?.preferBundle),
    bundleNote: k.portability?.bundleNote ?? null,
    options: k.portability?.options ?? [],
    defaultFace: kindCardFace(k),
    entries: hits.map((h) => ({ id: h.id, title: h.title, summary: k.line(h.id, USER), face: k.image?.(h.id) ?? null }))
  }
}

export function portabilityEstimate(input: {
  items: PortableExportItemSpec[]
  text?: string | null
  includeDependencies: boolean
  format: PortableExportRequest['format']
}) {
  return estimatePortableBundle(input)
}

function renderEntryMarkdown(k: Kind, id: string): string | null {
  if (!k.exportable) return null
  const own = k.export?.(id, USER)
  const raw = own?.markdown?.trim() ? own.markdown : k.card(id, USER)
  const resolved = resolveIncludes(raw).trim()
  return resolved || null
}

export function portabilityMarkdown(input: {
  items: PortableExportItemSpec[]
  text?: string | null
  includeDependencies: boolean
}): { markdown: string; count: number; skipped: number } {
  if (!input.items.length) {
    const clean = input.text ?? ''
    return { markdown: clean, count: clean.trim() ? 1 : 0, skipped: 0 }
  }
  const ordered: { kind: string; id: string }[] = input.includeDependencies
    ? (() => {
        const bundle = collectPortableBundle(input.items, true)
        const roots = bundle.entries.filter((e) => !e.isDependency)
        const deps = bundle.entries.filter((e) => e.isDependency)
        return [...roots, ...deps].map((e) => ({ kind: e.kind, id: e.id }))
      })()
    : input.items.map((i) => ({ kind: i.kind, id: i.id }))

  const sections: string[] = []
  let skipped = 0
  for (const item of ordered) {
    const k = kindNamed(item.kind)
    if (!k) {
      skipped += 1
      continue
    }
    const md = renderEntryMarkdown(k, item.id)
    if (md) sections.push(md)
    else skipped += 1
  }
  return { markdown: sections.join('\n\n---\n\n'), count: sections.length, skipped }
}

function resolvePicturePng(pictureId?: string | null, framedBase64?: string | null): Buffer {
  if (framedBase64) {
    const clean = framedBase64.replace(/^data:image\/png;base64,/, '')
    const bytes = Buffer.from(clean, 'base64')
    if (!isPng(bytes)) throw new Error('The framed card image is not a valid PNG.')
    return bytes
  }
  if (!pictureId) throw new Error('Choose a PNG picture to carry the export.')
  const meta = data.assets.get(pictureId)
  const bytes = data.assets.readBytes(meta)
  if (!isPng(bytes)) throw new Error(`${meta.name} is not a PNG picture.`)
  return bytes
}

function uniqueOutputFile(dir: string, subDir: string, baseName: string, ext: string, used: Set<string>): string {
  const folder = subDir ? path.join(dir, sanitizeFileName(subDir)) : dir
  const stem = sanitizeFileName(baseName, 'export')
  let candidate = path.join(folder, `${stem}${ext}`)
  for (let n = 2; used.has(candidate.toLowerCase()) || fs.existsSync(candidate); n++) {
    candidate = path.join(folder, `${stem}_${n}${ext}`)
  }
  used.add(candidate.toLowerCase())
  return candidate
}

function encodeOne(args: {
  format: PortableExportRequest['format']
  protection: PortableExportRequest['protection']
  password?: string
  about: CarryAbout
  entries: PortableEntryRecord[]
  text: string | null
  files: { meta: { id: string; name: string; size: number }; data: Buffer }[]
  pictureId?: string | null
  framedBase64?: string | null
}): Buffer {
  if (args.format === 'card') {
    const png = resolvePicturePng(args.pictureId, args.framedBase64)
    return encodeCardPng({
      png,
      about: args.about,
      entries: args.entries,
      text: args.text,
      files: args.files,
      protection: args.protection,
      password: args.password
    })
  }
  if (args.format === 'json') {
    return encodeJsonExport({
      about: args.about,
      entries: args.entries,
      text: args.text,
      files: args.files,
      protection: args.protection,
      password: args.password
    })
  }
  return encodeBundleArchive({
    about: args.about,
    entries: args.entries,
    text: args.text,
    files: args.files,
    protection: args.protection,
    password: args.password
  })
}

export function portabilityExport(req: PortableExportRequest): PortableExportResult {
  const textOnly = !req.items.length
  if (textOnly && !req.text?.trim()) {
    throw new Error('Select at least one entry or enter text to export.')
  }
  if (req.format !== 'markdown' && req.protection === 'password' && !req.password) {
    throw new Error('Enter a password to protect this export.')
  }

  const ext =
    req.format === 'markdown'
      ? '.md'
      : req.format === 'card'
        ? '.png'
        : req.format === 'bundle'
          ? '.sevenpack'
          : '.json'

  if (textOnly || req.splitMode === 'single' || req.format === 'bundle') {
    if (req.format === 'markdown') {
      const rendered = portabilityMarkdown({
        items: req.items,
        text: req.text,
        includeDependencies: req.includeDependencies
      })
      if (!rendered.markdown.trim()) throw new Error('The selected items cannot be exported as Markdown.')
      const buf = Buffer.from(rendered.markdown, 'utf8')
      const outPath = req.outputPath.toLowerCase().endsWith(ext) ? req.outputPath : `${req.outputPath}${ext}`
      writeUserFile(outPath, buf)
      return {
        files: [outPath],
        entryCount: req.items.length,
        dependencyCount: Math.max(0, rendered.count - req.items.length),
        assetCount: 0,
        bytes: buf.length
      }
    }
    const collected = req.items.length ? collectPortableBundle(req.items, req.includeDependencies) : null
    const entries = collected?.entries ?? []
    const files = collected?.files ?? []
    const about = collected?.about ?? buildCarryAbout([], req.text ?? '', 0)
    const buf = encodeOne({
      format: req.format,
      protection: req.protection,
      password: req.password,
      about,
      entries,
      text: req.items.length ? null : (req.text ?? ''),
      files,
      pictureId: req.pictureId,
      framedBase64: req.framedBase64
    })
    const outPath = req.outputPath.toLowerCase().endsWith(ext) ? req.outputPath : `${req.outputPath}${ext}`
    writeUserFile(outPath, buf)
    return {
      files: [outPath],
      entryCount: collected?.roots.length ?? 0,
      dependencyCount: entries.filter((e) => e.isDependency).length,
      assetCount: files.length,
      bytes: buf.length
    }
  }

  const dir = req.outputPath
  const usedPaths = new Set<string>()
  const writtenFiles: string[] = []
  let totalBytes = 0
  let depCount = 0
  const seenAssetIds = new Set<string>()

  const groups: { key: string; subDir: string; fileBase: string; items: PortableExportItemSpec[] }[] =
    req.splitMode === 'kind'
      ? [...new Set(req.items.map((i) => i.kind))].map((kindName) => {
          const k = kindNamed(kindName)
          const rawBase = k?.plural ?? kindName
          return {
            key: kindName,
            subDir: '',
            fileBase: req.prefixKind ? `${kindName}_${rawBase}` : rawBase,
            items: req.items.filter((i) => i.kind === kindName)
          }
        })
      : req.items.map((spec) => {
          const k = kindNamed(spec.kind)
          const title = k?.title(spec.id) ?? spec.id
          return {
            key: `${spec.kind}/${spec.id}`,
            subDir: k?.plural ?? spec.kind,
            fileBase: req.prefixKind ? `${spec.kind}_${title}` : title,
            items: [spec]
          }
        })

  for (const g of groups) {
    if (req.format === 'markdown') {
      const rendered = portabilityMarkdown({
        items: g.items,
        includeDependencies: req.includeDependencies
      })
      if (!rendered.markdown.trim()) continue
      const buf = Buffer.from(rendered.markdown, 'utf8')
      const target = uniqueOutputFile(dir, g.subDir, g.fileBase, ext, usedPaths)
      writeUserFile(target, buf)
      writtenFiles.push(target)
      totalBytes += buf.length
      depCount += Math.max(0, rendered.count - g.items.length)
      continue
    }
    const collected = collectPortableBundle(g.items, req.includeDependencies)
    for (const f of collected.files) seenAssetIds.add(f.meta.id)
    depCount += collected.entries.filter((e) => e.isDependency).length
    const buf = encodeOne({
      format: req.format,
      protection: req.protection,
      password: req.password,
      about: collected.about,
      entries: collected.entries,
      text: null,
      files: collected.files,
      pictureId: req.pictureId,
      framedBase64: req.framedByKey?.[g.key] ?? req.framedBase64
    })
    const target = uniqueOutputFile(dir, g.subDir, g.fileBase, ext, usedPaths)
    writeUserFile(target, buf)
    writtenFiles.push(target)
    totalBytes += buf.length
  }

  return {
    files: writtenFiles,
    entryCount: req.items.length,
    dependencyCount: depCount,
    assetCount: seenAssetIds.size,
    bytes: totalBytes
  }
}

function looseFor(source: PortableSource, used: number, maxBytes: number): LooseFile | null {
  return 'path' in source ? looseFiles(source.path, { left: maxBytes - used }) : null
}

function readSourceBytes(source: PortableSource, maxBytes: number): { bytes: Buffer; ext: string; text: string | null } {
  if ('text' in source) {
    const buf = Buffer.from(source.text, 'utf8')
    const ext = source.name ? path.extname(source.name).toLowerCase() : '.json'
    return { bytes: buf, ext, text: source.text }
  }
  if ('path' in source) {
    if (fs.statSync(source.path).size > maxBytes) throw new Error(`${path.basename(source.path)} is over the unpack limit. Raise "Maximum unpacked size" in Settings to open it.`)
    const bytes = fs.readFileSync(source.path)
    return { bytes, ext: path.extname(source.path).toLowerCase(), text: null }
  }
  const meta = data.assets.metaFor(source.asset)
  if (!meta) throw new Error('That file could not be found in Seven.')
  return { bytes: data.assets.readBytes(meta), ext: path.extname(meta.name).toLowerCase(), text: null }
}

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04])

function looksLikeZip(bytes: Buffer, ext: string): boolean {
  return ext === '.sevenpack' || ext === '.zip' || (bytes.length >= 4 && bytes.subarray(0, 4).equals(ZIP_MAGIC))
}

function rawJsonTitle(raw: Record<string, unknown>, fallback: string): string {
  for (const k of ['title', 'name', 'label']) {
    if (typeof raw[k] === 'string' && raw[k].trim()) return raw[k].trim()
  }
  return fallback
}

function rawJsonEntries(parsed: unknown, targetKind: string | null | undefined, sourceName: string): PortableEntryRecord[] {
  const list = Array.isArray(parsed) ? parsed : [parsed]
  const out: PortableEntryRecord[] = []
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return
    const rec = item as Record<string, unknown>
    const kind = typeof rec.kind === 'string' && kindNamed(rec.kind) ? rec.kind : targetKind
    if (!kind) return
    const title = rawJsonTitle(rec, list.length > 1 ? `${sourceName} ${idx + 1}` : sourceName)
    const id = typeof rec.id === 'string' && rec.id ? rec.id : title
    const value = 'value' in rec && rec.value && typeof rec.value === 'object' ? rec.value : rec
    out.push({ kind, id, title, value, isDependency: false })
  })
  return out
}

function buildPeekItems(entries: PortableEntryRecord[]): PortablePeekItem[] {
  return entries.map((e, index) => {
    const k = kindNamed(e.kind)
    const missingModule = !k
    const importable = isPortableKind(k)
    const existingId = k ? k.resolve(e.title, USER) : null
    const exists = Boolean(existingId)
    const isDependency = Boolean(e.isDependency)
    const resolution: PortableConflictResolution = !importable ? 'skip' : exists && isDependency ? 'skip' : 'copy'
    return {
      index,
      kind: e.kind,
      label: k?.label ?? e.kind,
      id: e.id,
      title: e.title,
      isDependency,
      exists,
      existingId,
      importable,
      missingModule,
      resolution
    }
  })
}

async function peekOneSource(
  source: PortableSource,
  targetKind: string | null | undefined,
  password?: string
): Promise<PortablePeekResult> {
  const prefs = readPortabilityPrefs()
  const maxBytes = prefs.maxUnpackMb * 1024 * 1024
  const vaultConfigured = Boolean(secure.keys)
  const vaultUnlocked = Boolean(secure.keys?.privateKey)

  try {
    const { bytes, ext, text } = readSourceBytes(source, maxBytes)

    if (isPng(bytes)) {
      let header: PeekHeader | null
      let decoded: DecodedPayload | null = null
      if (password) {
        decoded = decodeCardPng(bytes, password)
        header = {
          version: decoded.version,
          protection: decoded.protection,
          savedAt: decoded.savedAt,
          about: decoded.about,
          locked: false,
          wrongVaultKey: false,
          body: decoded.body,
          fileData: decoded.fileData
        }
      } else {
        header = peekCardPng(bytes)
      }
      if (!header) {
        return {
          source,
          container: 'card',
          version: 3,
          protection: 'none',
          locked: false,
          vaultConfigured,
          vaultUnlocked,
          wrongVaultKey: false,
          savedAt: Date.now(),
          about: null,
          hasPicture: true,
          items: [],
          text: null,
          fileCount: 0,
          error: 'This PNG picture does not carry any Seven export data.'
        }
      }
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'card',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: true,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0
      }
    }

    if (looksLikeZip(bytes, ext)) {
      const header: PeekHeader = password
        ? await decodeBundleArchive(bytes, maxBytes, password, decodeKindBundle).then((d) => ({
            version: d.version,
            protection: d.protection,
            savedAt: d.savedAt,
            about: d.about,
            locked: false,
            wrongVaultKey: false,
            body: d.body,
            fileData: d.fileData
          }))
        : await peekBundleArchive(bytes, maxBytes, decodeKindBundle)
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'bundle',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: false,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0
      }
    }

    const rawText = text ?? bytes.toString('utf8')
    let parsed: unknown
    try {
      parsed = JSON.parse(rawText)
    } catch {
      return {
        source,
        container: 'text',
        version: 3,
        protection: 'none',
        locked: false,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: false,
        savedAt: Date.now(),
        about: { kind: null, label: 'Text', title: rawText.trim().slice(0, 60) || 'Text', also: [] },
        hasPicture: false,
        items: [],
        text: rawText,
        fileCount: 0
      }
    }

    if (isPortableJsonEnvelope(parsed)) {
      const header: PeekHeader = password
        ? (() => {
            const d = decodeJsonEnvelope(parsed, password, looseFor(source, bytes.length, maxBytes))
            return {
              version: d.version,
              protection: d.protection,
              savedAt: d.savedAt,
              about: d.about,
              locked: false,
              wrongVaultKey: false,
              body: d.body,
              fileData: d.fileData,
              missing: d.missing
            }
          })()
        : peekJsonEnvelope(parsed, looseFor(source, bytes.length, maxBytes))
      const items = header.body ? buildPeekItems(header.body.entries) : []
      return {
        source,
        container: 'json',
        version: header.version,
        protection: header.protection,
        locked: header.locked,
        vaultConfigured,
        vaultUnlocked,
        wrongVaultKey: header.wrongVaultKey,
        savedAt: header.savedAt,
        about: header.about,
        hasPicture: false,
        items,
        text: header.body?.text ?? null,
        fileCount: header.body?.files.length ?? 0,
        missingFiles: header.missing ?? []
      }
    }

    const sourceLabel = 'path' in source ? path.basename(source.path, ext) : 'name' in source && source.name ? path.basename(source.name, ext) : 'Imported entry'
    const entries = rawJsonEntries(parsed, targetKind, sourceLabel)
    if (!entries.length) {
      throw new Error(
        targetKind
          ? `Could not match this JSON to ${kindNamed(targetKind)?.plural ?? targetKind}.`
          : 'This JSON is not a Seven export package. Open a specific kind (or pick a target kind) to import raw JSON directly.'
      )
    }
    return {
      source,
      container: 'raw-json',
      version: 3,
      protection: 'none',
      locked: false,
      vaultConfigured,
      vaultUnlocked,
      wrongVaultKey: false,
      savedAt: Date.now(),
      about: buildCarryAbout(entries, null, entries.length),
      hasPicture: false,
      items: buildPeekItems(entries),
      text: null,
      fileCount: 0
    }
  } catch (err) {
    return {
      source,
      container: 'json',
      version: 3,
      protection: 'none',
      locked: false,
      vaultConfigured,
      vaultUnlocked,
      wrongVaultKey: false,
      savedAt: Date.now(),
      about: null,
      hasPicture: false,
      items: [],
      text: null,
      fileCount: 0,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

export async function portabilityPeek(input: {
  sources: PortableSource[]
  targetKind?: string | null
  password?: string
}): Promise<PortablePeekResult[]> {
  return Promise.all(input.sources.map((s) => peekOneSource(s, input.targetKind, input.password)))
}

export async function portabilityImport(req: PortableImportRequest): Promise<PortableImportResult> {
  const prefs = readPortabilityPrefs()
  const maxBytes = prefs.maxUnpackMb * 1024 * 1024
  const { bytes, ext, text } = readSourceBytes(req.source, maxBytes)

  let pictureAssetId: string | null = null
  const keepPicture = (into: ImportPlace | null): string | null => {
    if ('asset' in req.source) return req.source.asset
    if ('path' in req.source && isPng(bytes)) {
      const fresh = freshFiles()
      const added = data.assets.registerBytes(path.basename(req.source.path), bytes, {
        tool: 'portability',
        sessionId: null,
        original: path.basename(req.source.path)
      })
      if (fresh(added)) {
        if (into) data.assets.move(added.id, into.folder('Files'))
        else fileArrived([{ meta: added, owner: null }], req.pictureFolder)
      }
      return added.id
    }
    return null
  }

  if (req.keepPictureOnly) {
    pictureAssetId = keepPicture(null)
    return { imported: [], skipped: [], text: null, pictureAssetId, folder: null }
  }

  let decoded: DecodedPayload
  if (isPng(bytes)) {
    decoded = decodeCardPng(bytes, req.password)
  } else if (looksLikeZip(bytes, ext)) {
    decoded = await decodeBundleArchive(bytes, maxBytes, req.password, decodeKindBundle)
  } else {
    const rawText = text ?? bytes.toString('utf8')
    const parsed = JSON.parse(rawText) as unknown
    if (isPortableJsonEnvelope(parsed)) {
      decoded = decodeJsonEnvelope(parsed, req.password, looseFor(req.source, bytes.length, maxBytes))
      if (decoded.missing?.length) throw new Error(`These files aren't in the export or beside it: ${decoded.missing.join(', ')}`)
    } else {
      const sourceLabel = 'path' in req.source ? path.basename(req.source.path, ext) : 'name' in req.source && req.source.name ? path.basename(req.source.name, ext) : 'Imported entry'
      const entries = rawJsonEntries(parsed, req.targetKind, sourceLabel)
      if (!entries.length) throw new Error('Could not recognize any importable items in this JSON file.')
      decoded = {
        version: 3,
        protection: 'none',
        savedAt: Date.now(),
        about: buildCarryAbout(entries, null, entries.length),
        body: { entries, text: null, files: [] },
        fileData: new Map()
      }
    }
  }

  if (decoded.body.text !== null && !decoded.body.entries.length) {
    if (req.keepPicture && isPng(bytes)) pictureAssetId = keepPicture(null)
    return { imported: [], skipped: [], text: decoded.body.text, pictureAssetId, folder: null }
  }

  const place = new ImportPlace(req.folder, decoded.about?.title || sourceTitle(req.source, ext) || 'Import')
  if (req.keepPicture && isPng(bytes)) pictureAssetId = keepPicture(null)
  const assetIds = new Map<string, string>()
  const fresh = freshFiles()
  const arrived: { from: string; id: string; parent: string | null }[] = []
  for (const f of decoded.body.files) {
    const buf = decoded.fileData.get(f.id) ?? Buffer.alloc(0)
    const added = data.assets.registerBytes(f.name, buf, { tool: 'portability', sessionId: null, original: f.name })
    assetIds.set(f.id, added.id)
    if (fresh(added)) arrived.push({ from: f.id, id: added.id, parent: added.parent ?? null })
  }

  const resolutionMap = new Map((req.resolutions ?? []).map((r) => [r.index, r.mode]))
  const made: { kind: string; old: string; id: string }[] = []
  const landed = new Map<number, { kind: Kind; id: string; title: string }>()
  const values = decoded.body.entries.map((e) => e.value)
  const imported: PortableImportEntryResult[] = []
  const skipped: { title: string; reason: string }[] = []
  const canonical = (name: string) => kindNamed(name)?.kind ?? name
  const entryResolver = (old: string, kindName?: string) =>
    made.find((m) => m.old === old && (!kindName || canonical(m.kind) === canonical(kindName)))?.id ?? old

  decoded.body.entries.forEach((e, index) => {
    const k = kindNamed(e.kind)
    if (!isPortableKind(k)) {
      skipped.push({ title: e.title, reason: k ? `${k.label} cannot be imported` : `Missing module for ${e.kind}` })
      return
    }
    const existingId = k.resolve(e.title, USER)
    const conflictMode: PortableConflictResolution = existingId
      ? (e.isDependency ? 'skip' : (req.defaultMode ?? 'copy'))
      : 'copy'
    const mode = resolutionMap.get(index) ?? conflictMode
    if (mode === 'skip') {
      if (existingId) made.push({ kind: e.kind, old: e.id, id: existingId })
      skipped.push({ title: e.title, reason: existingId ? 'Reused existing entry' : 'Skipped by user' })
      return
    }
    const replace = mode === 'replace' ? existingId : null
    const swappedValue = swapAssets(e.value, assetIds)
    // Scan for Tier 2 hard triggers in persona text before unpacking
    void scanPersonaTextForTier2(JSON.stringify(swappedValue)).then((scanResult) => {
      if (scanResult !== 'UNAVAILABLE' && scanResult > 0) {
        console.warn('Import warning: Persona text contains Tier 2 hard triggers. Consider reviewing before proceeding.')
      }
    }).catch(() => undefined)
    const parent = replace || !k.pageTypes?.length || k.placesOwnFiles ? null : placeIn(k.kind, null)
    const newId = k.unpack(swappedValue, { replace, parent, targetWorld: req.targetWorld ?? null, entry: entryResolver })
    landed.set(index, { kind: k, id: newId, title: e.title })
    made.push({ kind: e.kind, old: e.id, id: newId })
    const effectiveMode = replace ? 'replace' : 'copy'
    imported.push({ kind: e.kind, id: newId, title: k.title(newId), mode: effectiveMode })
  })

  placeArrived(arrived, values, landed, place, req.pictureFolder)
  if (req.tags?.length) {
    for (const { kind, id } of landed.values()) tagStore.change(kind.kind, id, req.tags, [])
    for (const file of arrived) tagStore.change(fileKind.kind, file.id, req.tags, [])
  }

  return {
    imported,
    skipped,
    text: decoded.body.text,
    pictureAssetId,
    folder: madeFolder(place.made())
  }
}

function madeFolder(id: string | null): { kind: string; id: string } | null {
  return id ? { kind: folderKind.kind, id } : null
}

function sourceTitle(source: PortableImportRequest['source'], ext: string): string | null {
  if ('path' in source) return path.basename(source.path, ext)
  if ('name' in source && source.name) return path.basename(source.name, ext)
  return null
}

function placeArrived(
  arrived: { from: string; id: string; parent: string | null }[],
  values: unknown[],
  landed: Map<number, { kind: Kind; id: string; title: string }>,
  place: ImportPlace,
  pictureFolder: string | null | undefined
): void {
  for (const file of arrived) {
    const meta = data.assets.metaFor(file.id)
    if (!meta || (meta.parent ?? null) !== file.parent) continue
    if (meta.kind === 'image' && typeof pictureFolder === 'string') {
      data.assets.move(file.id, pictureFolder ? data.pages.makeFolders(pictureFolder) : null)
      continue
    }
    const users = usersOf(file.from, values).filter((i) => landed.has(i))
    const only = users.length === 1 ? landed.get(users[0]) : undefined
    if (landed.size <= 1) {
      data.assets.move(file.id, place.folder())
      continue
    }
    if (!only) {
      data.assets.move(file.id, place.folder(users.length ? 'Shared' : ''))
      continue
    }
    data.assets.move(file.id, place.folder(folderName(only.title)))
  }
}

export function portabilityDefaultAbout(entries: PortableEntryRecord[], text: string | null): CarryAbout {
  return buildCarryAbout(entries, text)
}

export function portabilityCollectAssets(entries: PortableEntryRecord[]): string[] {
  return assetsIn(entries.map((e) => e.value))
}

export function portabilityFreeName(name: string, taken: (n: string) => boolean): string {
  return freeName(name, taken)
}

export type KindLookup = Kind
