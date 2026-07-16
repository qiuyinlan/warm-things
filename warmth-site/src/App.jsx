import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Sphere, Stars } from '@react-three/drei'
import {
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { storageBucket, supabase, supabaseEnabled } from './lib/supabase'
import './App.css'

const entriesStorageKey = 'warmth-site-entries-v2'
const projectsStorageKey = 'warmth-site-projects-v1'
const legacyEntriesStorageKey = 'warmth-site-entries'
const musicPreferenceKey = 'warmth-site-music-enabled'

const musicChords = [
  [261.63, 329.63, 392],
  [293.66, 349.23, 440],
  [246.94, 329.63, 392],
  [220, 293.66, 369.99],
]

const defaultEntryForm = {
  type: 'image',
  title: '',
  content: '',
  tags: '',
  linkUrl: '',
  file: null,
  projectId: '',
  createdAt: getTodayInputValue(),
}

const defaultProjectForm = {
  name: '',
  summary: '',
}

const defaultAuthForm = {
  email: '',
  password: '',
}

const composerTypeMeta = {
  image: {
    actionLabel: '上传图片',
    heading: '放进一张图片',
  },
  text: {
    actionLabel: '写文字',
    heading: '写下一段文字',
  },
  link: {
    actionLabel: '存链接',
    heading: '收藏一个链接',
  },
}

function buildDemoArtwork({ title, subtitle, palette }) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1600">
      <defs>
        <linearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${palette[0]}" />
          <stop offset="50%" stop-color="${palette[1]}" />
          <stop offset="100%" stop-color="${palette[2]}" />
        </linearGradient>
      </defs>
      <rect width="1200" height="1600" fill="url(#sky)" />
      <circle cx="1020" cy="280" r="160" fill="rgba(255,255,255,0.42)" />
      <circle cx="220" cy="1180" r="220" fill="rgba(255,255,255,0.22)" />
      <path d="M0 1120C180 1040 320 1060 480 1135C690 1235 840 1350 1200 1180V1600H0Z" fill="rgba(255,255,255,0.45)" />
      <path d="M0 1260C240 1120 400 1180 540 1235C760 1330 940 1430 1200 1320V1600H0Z" fill="rgba(255,255,255,0.28)" />
      <text x="86" y="156" fill="rgba(255,255,255,0.96)" font-size="60" font-family="Georgia, serif" letter-spacing="3">Warmth</text>
      <text x="86" y="1320" fill="#35281f" font-size="96" font-family="Georgia, serif">${title}</text>
      <text x="86" y="1406" fill="#56463f" font-size="38" font-family="Arial, sans-serif">${subtitle}</text>
    </svg>
  `

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

const demoHomeEntries = [
  {
    id: 'seed-home-1',
    type: 'image',
    title: '午后有风',
    content: '想把让人慢下来的颜色都留在这里，打开就会觉得今天没有白过。',
    tags: ['全部', '开心', '风景'],
    createdAt: '2026-07-04T08:30:00.000Z',
    imageUrl: buildDemoArtwork({
      title: 'Soft Afternoon',
      subtitle: 'Keep the gentle light close.',
      palette: ['#ffd8c2', '#fef4d7', '#d8f0e1'],
    }),
  },
  {
    id: 'seed-home-2',
    type: 'text',
    title: '今日便签',
    content: '认真生活的奖励，也许就是在某个普通时刻，突然被一阵风、一束光，或者一句话安慰到。',
    tags: ['全部', '文字', '想记住'],
    createdAt: '2026-07-04T05:16:00.000Z',
  },
  {
    id: 'seed-home-3',
    type: 'link',
    title: '想反复看的摄影灵感',
    content: '这个网站的大图节奏和留白很舒服，适合参考首页图片占比。',
    linkUrl: 'https://photos.sambecker.com',
    tags: ['全部', '链接', '网站灵感'],
    createdAt: '2026-07-03T16:20:00.000Z',
  },
]

const demoProjectIds = new Set(['seed-project-1', 'seed-project-2'])
const demoProjectEntryIds = new Set([
  'seed-project-entry-1',
  'seed-project-entry-2',
  'seed-project-entry-3',
])

function normalizeTags(tagText, type) {
  const pieces = tagText
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)

  const base = ['全部']

  if (type === 'text') {
    base.push('文字')
  }

  if (type === 'link') {
    base.push('链接')
  }

  return [...new Set([...base, ...pieces])]
}

function getTodayInputValue() {
  const now = new Date()
  const year = now.getFullYear()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateInputToIso(dateValue) {
  const [year, month, day] = dateValue.split('-').map(Number)
  return new Date(year, month - 1, day, 12, 0, 0, 0).toISOString()
}

function isoToDateInputValue(isoString) {
  if (!isoString) {
    return getTodayInputValue()
  }

  const date = new Date(isoString)
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

function sanitizeFileName(fileName) {
  const lastDotIndex = fileName.lastIndexOf('.')
  const rawBaseName = lastDotIndex > 0 ? fileName.slice(0, lastDotIndex) : fileName
  const rawExtension = lastDotIndex > 0 ? fileName.slice(lastDotIndex + 1) : ''

  const baseName = rawBaseName
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()

  const extension = rawExtension
    .normalize('NFKD')
    .replace(/[^\w]/g, '')
    .toLowerCase()

  const safeBaseName = baseName || 'upload'
  return extension ? `${safeBaseName}.${extension}` : safeBaseName
}

function formatDate(isoString) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
  }).format(new Date(isoString))
}

function formatTimelineDate(isoString) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(isoString))
}

function previewText(entry) {
  if (entry.type === 'image') {
    return ''
  }

  return entry.content.length > 38 ? `${entry.content.slice(0, 38)}...` : entry.content
}

function getDisplayTitle(entry) {
  return entry.title?.trim() ?? ''
}

function getFirstContentLine(content) {
  return (content ?? '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? ''
}

function getTextureHeading(entry) {
  const title = getDisplayTitle(entry)

  if (title) {
    return title
  }

  if (entry.type === 'image') {
    return ''
  }

  const firstLine = getFirstContentLine(entry.content)
  return firstLine.length > 38 ? `${firstLine.slice(0, 38)}...` : firstLine
}

function getEntryAlt(entry) {
  const title = getDisplayTitle(entry)

  if (title) {
    return title
  }

  if (entry.type === 'image') {
    return '上传的图片'
  }

  if (entry.type === 'link') {
    return '收藏的链接'
  }

  return '上传的文字'
}

function getCustomTags(entry) {
  return (entry.tags ?? []).filter((tag) => !['全部', '文字', '链接'].includes(tag))
}

function getProjectStoragePath(publicUrl) {
  if (!publicUrl) {
    return ''
  }

  const marker = `/${storageBucket}/`
  const markerIndex = publicUrl.indexOf(marker)

  if (markerIndex === -1) {
    return ''
  }

  const path = publicUrl.slice(markerIndex + marker.length).split('?')[0]
  return decodeURIComponent(path)
}

function sortEntries(entries, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1

  return [...entries].sort((left, right) => {
    return factor * (new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
  })
}

function sortProjects(projects) {
  return [...projects].sort((left, right) => {
    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  })
}

function normalizeEntry(entry) {
  return {
    id: entry.id ?? generateId(),
    userId: entry.userId ?? '',
    type: entry.type ?? 'text',
    title: entry.title ?? '',
    content: entry.content ?? '',
    linkUrl: entry.linkUrl ?? '',
    imageUrl: entry.imageUrl ?? '',
    tags: Array.isArray(entry.tags) && entry.tags.length > 0 ? entry.tags : ['全部'],
    projectId: entry.projectId ?? '',
    createdAt: entry.createdAt ?? new Date().toISOString(),
  }
}

function normalizeProject(project) {
  return {
    id: project.id ?? generateId(),
    userId: project.userId ?? '',
    name: (project.name ?? '').trim(),
    summary: project.summary ?? '',
    createdAt: project.createdAt ?? new Date().toISOString(),
  }
}

function migrateLegacyEntries(legacyEntries) {
  return {
    entries: sortEntries(
      legacyEntries.map((entry) =>
        normalizeEntry({
          ...entry,
          projectId: '',
        }),
      ),
    ),
    projects: [],
  }
}

function getDefaultLocalData() {
  return {
    entries: sortEntries(demoHomeEntries.map(normalizeEntry)),
    projects: [],
  }
}

function sanitizePersistedLocalData(data) {
  const projects = data.projects
    .map(normalizeProject)
    .filter((project) => !demoProjectIds.has(project.id))

  const projectIds = new Set(projects.map((project) => project.id))

  const entries = data.entries
    .map(normalizeEntry)
    .filter((entry) => !demoProjectEntryIds.has(entry.id))
    .map((entry) => ({
      ...entry,
      projectId: projectIds.has(entry.projectId) ? entry.projectId : '',
    }))

  return {
    entries: sortEntries(entries),
    projects: sortProjects(projects),
  }
}

function loadLocalData() {
  try {
    const savedEntries = window.localStorage.getItem(entriesStorageKey)
    const savedProjects = window.localStorage.getItem(projectsStorageKey)

    if (savedEntries || savedProjects) {
      return sanitizePersistedLocalData({
        entries: sortEntries((savedEntries ? JSON.parse(savedEntries) : []).map(normalizeEntry)),
        projects: sortProjects((savedProjects ? JSON.parse(savedProjects) : []).map(normalizeProject)),
      })
    }

    const legacyEntries = window.localStorage.getItem(legacyEntriesStorageKey)

    if (legacyEntries) {
      return migrateLegacyEntries(JSON.parse(legacyEntries))
    }

    return getDefaultLocalData()
  } catch {
    return getDefaultLocalData()
  }
}

function toEntry(row) {
  return normalizeEntry({
    id: row.id,
    userId: row.user_id ?? '',
    type: row.type,
    title: row.title ?? '',
    content: row.content ?? '',
    linkUrl: row.link_url ?? '',
    imageUrl: row.image_url ?? '',
    tags: Array.isArray(row.tags) && row.tags.length > 0 ? row.tags : ['全部'],
    projectId: row.project_id ?? '',
    createdAt: row.created_at,
  })
}

function toProject(row) {
  return normalizeProject({
    id: row.id,
    userId: row.user_id ?? '',
    name: row.name ?? '',
    summary: row.summary ?? '',
    createdAt: row.created_at,
  })
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

function getWrappedLines(context, text, maxWidth, maxLines) {
  const lines = []
  let currentLine = ''

  for (const char of text) {
    const nextLine = currentLine + char

    if (context.measureText(nextLine).width > maxWidth && currentLine) {
      lines.push(currentLine)
      currentLine = char

      if (lines.length === maxLines) {
        break
      }
    } else {
      currentLine = nextLine
    }
  }

  if (lines.length < maxLines && currentLine) {
    lines.push(currentLine)
  }

  if (lines.length === maxLines && currentLine !== lines[lines.length - 1]) {
    const lastLine = lines[lines.length - 1]
    lines[lines.length - 1] = `${lastLine.slice(0, Math.max(0, lastLine.length - 1))}…`
  }

  return lines
}

function createImageElement(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图片加载失败'))
    image.src = source
  })
}

function drawImageCover(context, image, width, height) {
  const canvasRatio = width / height
  const imageRatio = image.width / image.height

  let drawWidth = width
  let drawHeight = height
  let offsetX = 0
  let offsetY = 0

  if (imageRatio > canvasRatio) {
    drawHeight = height
    drawWidth = height * imageRatio
    offsetX = (width - drawWidth) / 2
  } else {
    drawWidth = width
    drawHeight = width / imageRatio
    offsetY = (height - drawHeight) / 2
  }

  context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight)
}

async function createEntryTexture(entry) {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  const textureHeading = getTextureHeading(entry)

  if (!context) {
    throw new Error('无法创建画布')
  }

  roundedRect(context, 8, 8, size - 16, size - 16, 64)
  context.save()
  context.clip()

  if (entry.type === 'image' && entry.imageUrl) {
    const image = await createImageElement(entry.imageUrl)
    drawImageCover(context, image, size, size)

    const gradient = context.createLinearGradient(0, 280, 0, size)
    gradient.addColorStop(0, 'rgba(22, 14, 10, 0)')
    gradient.addColorStop(1, 'rgba(22, 14, 10, 0.68)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)

    if (textureHeading) {
      context.fillStyle = 'rgba(255, 248, 242, 0.95)'
      context.font = '600 34px "Manrope", sans-serif'
      getWrappedLines(context, textureHeading, size - 96, 2).forEach((line, index) => {
        context.fillText(line, 46, size - 82 + index * 38)
      })
    }
  } else {
    const baseGradient = context.createLinearGradient(0, 0, size, size)

    if (entry.type === 'text') {
      baseGradient.addColorStop(0, '#fff2e7')
      baseGradient.addColorStop(1, '#fffaf3')
    } else {
      baseGradient.addColorStop(0, '#e8fff2')
      baseGradient.addColorStop(1, '#fbfffd')
    }

    context.fillStyle = baseGradient
    context.fillRect(0, 0, size, size)

    const glow = context.createRadialGradient(size * 0.86, size * 0.14, 12, size * 0.86, size * 0.14, size * 0.4)
    glow.addColorStop(0, entry.type === 'text' ? 'rgba(255, 199, 162, 0.7)' : 'rgba(174, 232, 203, 0.7)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = glow
    context.fillRect(0, 0, size, size)

    context.fillStyle = entry.type === 'text' ? '#d57b53' : '#4f9c74'
    roundedRect(context, 36, 34, 72, 72, 24)
    context.fill()

    context.fillStyle = '#fffaf4'
    context.font = '800 34px "Manrope", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(entry.type === 'text' ? '字' : '链', 72, 70)

    context.textAlign = 'left'
    context.textBaseline = 'alphabetic'
    context.fillStyle = '#392d28'
    context.font = '700 40px "Manrope", sans-serif'

    if (textureHeading) {
      getWrappedLines(context, textureHeading, size - 84, 3).forEach((line, index) => {
        context.fillText(line, 38, 168 + index * 46)
      })
    }

    context.fillStyle = '#6d635c'
    context.font = '500 28px "Manrope", sans-serif'
    getWrappedLines(context, previewText(entry), size - 84, textureHeading ? 5 : 8).forEach((line, index) => {
      context.fillText(line, 38, (textureHeading ? 332 : 186) + index * 34)
    })
  }

  context.restore()

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true

  return texture
}

function useEntryTexture(entry) {
  const [texture, setTexture] = useState(null)

  useEffect(() => {
    let active = true
    let currentTexture = null

    createEntryTexture(entry)
      .then((nextTexture) => {
        if (!active) {
          nextTexture.dispose()
          return
        }

        currentTexture = nextTexture
        setTexture(nextTexture)
      })
      .catch(() => {
        setTexture(null)
      })

    return () => {
      active = false

      if (currentTexture) {
        currentTexture.dispose()
      }
    }
  }, [entry])

  return texture
}

function GlobeShell() {
  return (
    <group>
      <Sphere args={[3.02, 64, 64]}>
        <meshPhysicalMaterial
          color="#f4cdb0"
          roughness={0.3}
          metalness={0.02}
          transmission={0.08}
          transparent
          opacity={0.36}
          clearcoat={0.9}
        />
      </Sphere>

      <Sphere args={[2.9, 48, 48]}>
        <meshBasicMaterial color="#fff9f1" transparent opacity={0.08} />
      </Sphere>

      <mesh rotation={[Math.PI / 2.5, 0, Math.PI / 8]}>
        <torusGeometry args={[3.42, 0.012, 12, 180]} />
        <meshBasicMaterial color="#ffe6d2" transparent opacity={0.55} />
      </mesh>
    </group>
  )
}

function GlobeFacet({ entry, index, total, onSelect }) {
  const texture = useEntryTexture(entry)

  const { position, quaternion, scale } = useMemo(() => {
    const radius = 3.08
    const offset = index + 0.5
    const phi = Math.acos(1 - (2 * offset) / total)
    const theta = Math.PI * (1 + Math.sqrt(5)) * offset
    const normal = new Vector3(
      Math.cos(theta) * Math.sin(phi),
      Math.cos(phi),
      Math.sin(theta) * Math.sin(phi),
    ).normalize()
    const tileQuaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal)
    const tileScale = total > 28 ? 0.56 : total > 18 ? 0.66 : total > 10 ? 0.8 : 0.94

    return {
      position: normal.multiplyScalar(radius),
      quaternion: tileQuaternion,
      scale: [tileScale, tileScale, 1],
    }
  }, [index, total])

  return (
    <mesh
      position={position}
      quaternion={quaternion}
      scale={scale}
      onClick={() => onSelect(entry)}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        color={texture ? '#ffffff' : '#f8efe3'}
        map={texture}
        transparent
        side={DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}

function GlobeScene({ entries, onSelect }) {
  return (
    <Canvas camera={{ position: [0, 0, 8.8], fov: 34 }} dpr={[1, 2]}>
      <color attach="background" args={['#f8efe3']} />
      <fog attach="fog" args={['#f8efe3', 9, 16]} />
      <ambientLight intensity={1.35} />
      <directionalLight position={[6, 6, 5]} intensity={1.25} color="#fff5ec" />
      <pointLight position={[-5, -2, -4]} intensity={1.05} color="#ffd9bf" />
      <Stars radius={17} depth={10} count={900} factor={2.8} saturation={0.4} fade speed={0.45} />

      <GlobeShell />

      {entries.map((entry, index) => (
        <GlobeFacet
          key={entry.id}
          entry={entry}
          index={index}
          total={Math.max(entries.length, 1)}
          onSelect={onSelect}
        />
      ))}

      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={5.8}
        maxDistance={10}
        autoRotate
        autoRotateSpeed={0.6}
      />
    </Canvas>
  )
}

function FlatWall({ entries, onSelect }) {
  const feedRef = useRef(null)
  const itemRefs = useRef(new Map())
  const [rowSpans, setRowSpans] = useState({})

  useEffect(() => {
    const feed = feedRef.current

    if (!feed) {
      return undefined
    }

    let frameId = 0

    const measure = () => {
      frameId = 0

      const styles = window.getComputedStyle(feed)
      const rowHeight = Number.parseFloat(styles.getPropertyValue('grid-auto-rows'))
      const gap = Number.parseFloat(styles.getPropertyValue('row-gap'))

      if (!rowHeight) {
        return
      }

      const nextSpans = {}

      itemRefs.current.forEach((node, id) => {
        const height = node.getBoundingClientRect().height
        const span = Math.max(1, Math.ceil((height + gap) / (rowHeight + gap)))
        nextSpans[id] = span
      })

      setRowSpans((current) => {
        const currentKeys = Object.keys(current)
        const nextKeys = Object.keys(nextSpans)

        if (
          currentKeys.length === nextKeys.length &&
          nextKeys.every((key) => current[key] === nextSpans[key])
        ) {
          return current
        }

        return nextSpans
      })
    }

    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frameId)
      frameId = window.requestAnimationFrame(measure)
    }

    scheduleMeasure()

    const observer = new ResizeObserver(() => {
      scheduleMeasure()
    })

    observer.observe(feed)
    itemRefs.current.forEach((node) => observer.observe(node))

    window.addEventListener('resize', scheduleMeasure)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
      window.cancelAnimationFrame(frameId)
    }
  }, [entries])

  function getWallLayoutClass(entry) {
    if (entry.type === 'image') {
      return 'layout-image'
    }

    if (entry.type === 'link') {
      return entry.content.length > 70 ? 'layout-link-wide' : 'layout-link'
    }

    const contentLength = `${getDisplayTitle(entry)} ${entry.content}`.trim().length

    if (contentLength > 120) {
      return 'layout-text-tall'
    }

    if (contentLength > 60) {
      return 'layout-text-wide'
    }

    return 'layout-text-compact'
  }

  return (
    <div ref={feedRef} className="feed">
      {entries.map((entry) => (
        <article
          key={entry.id}
          ref={(node) => {
            if (node) {
              itemRefs.current.set(entry.id, node)
            } else {
              itemRefs.current.delete(entry.id)
            }
          }}
          className={`entry-card entry-${entry.type} ${getWallLayoutClass(entry)}`}
          style={rowSpans[entry.id] ? { gridRowEnd: `span ${rowSpans[entry.id]}` } : undefined}
          onClick={() => onSelect(entry)}
        >
          {entry.type === 'image' && <img src={entry.imageUrl} alt={getEntryAlt(entry)} className="entry-image" />}

          <div className="entry-body">
            <div className="entry-meta">
              <span>{formatDate(entry.createdAt)}</span>
            </div>

            {getDisplayTitle(entry) && <h2>{getDisplayTitle(entry)}</h2>}

            {entry.type !== 'image' && entry.content && <p className="entry-content">{entry.content}</p>}

            {entry.type === 'link' && (
              <a
                className="link-button"
                href={entry.linkUrl}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => event.stopPropagation()}
              >
                直接打开
              </a>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

function getEntryTypeLabel(type) {
  if (type === 'image') {
    return '图片'
  }

  if (type === 'link') {
    return '链接'
  }

  return '文字'
}

function ProjectsView({
  projects,
  selectedProject,
  onSelectProject,
  onBack,
  onSelectEntry,
  onCreateProject,
  onCreateEntry,
}) {
  if (selectedProject) {
    return (
      <section className="project-detail">
        <div className="project-detail-hero">
          <div>
            <button className="ghost-button" type="button" onClick={onBack}>
              返回项目列表
            </button>
            <p className="eyebrow">Project Timeline</p>
            <h1>{selectedProject.name}</h1>
            {selectedProject.summary && <p className="project-summary">{selectedProject.summary}</p>}
            <div className="project-meta-strip">
              <span>{selectedProject.timelineEntries.length} 条进展</span>
              <span>开始于 {formatTimelineDate(selectedProject.firstAt)}</span>
              <span>最近更新 {formatTimelineDate(selectedProject.latestAt)}</span>
            </div>
          </div>

          <div className="project-hero-actions">
            <button
              className="primary-button"
              type="button"
              onClick={() => onCreateEntry('image', selectedProject.id)}
            >
              上传项目图片
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => onCreateEntry('text', selectedProject.id)}
            >
              写项目进展
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => onCreateEntry('link', selectedProject.id)}
            >
              存项目链接
            </button>
          </div>
        </div>

        {selectedProject.timelineEntries.length === 0 ? (
          <div className="empty-state">这个项目还没有进展，先上传一张图或写一段进度吧。</div>
        ) : (
          <div className="timeline">
            {selectedProject.timelineEntries.map((entry, index) => (
              <article key={entry.id} className="timeline-item" onClick={() => onSelectEntry(entry)}>
                <div className="timeline-marker">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                </div>
                <div className="timeline-card">
                  <div className="timeline-copy">
                    <p className="timeline-date">{formatTimelineDate(entry.createdAt)}</p>
                    <div className="timeline-title-row">
                      <h2>{getDisplayTitle(entry) || getEntryTypeLabel(entry.type)}</h2>
                      <span>{getEntryTypeLabel(entry.type)}</span>
                    </div>
                    {entry.content && <p>{entry.content}</p>}
                    {entry.type === 'link' && entry.linkUrl && (
                      <a
                        className="link-button"
                        href={entry.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(event) => event.stopPropagation()}
                      >
                        直接打开
                      </a>
                    )}
                  </div>

                  {entry.type === 'image' && entry.imageUrl && (
                    <img src={entry.imageUrl} alt={getEntryAlt(entry)} className="timeline-image" />
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="project-board">
      <div className="project-board-header">
        <div>
          <p className="eyebrow">Projects</p>
          <h1>项目板块</h1>
          <p>项目是独立于首页的。先创建项目，再在项目内部按时间记录图片、文字和链接进展。</p>
        </div>

        <button className="primary-button" type="button" onClick={onCreateProject}>
          创建项目
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="empty-state">还没有项目。点右上角“创建项目”，然后再进入项目里上传进展。</div>
      ) : (
        <div className="project-grid">
          {projects.map((project) => (
            <article key={project.id} className="project-card" onClick={() => onSelectProject(project.id)}>
              <div className="project-card-cover">
                {project.cover?.imageUrl ? (
                  <img src={project.cover.imageUrl} alt={project.name} />
                ) : (
                  <div className="project-card-placeholder">{project.name.slice(0, 2)}</div>
                )}
              </div>
              <div className="project-card-copy">
                <p className="project-count">{project.timelineEntries.length} 条进展</p>
                <h2>{project.name}</h2>
                {project.summary && <p className="project-card-summary">{project.summary}</p>}
                <p className="project-card-meta">
                  最近更新 {formatDate(project.latestAt)}
                  {project.timelineEntries.length > 0 ? `，从 ${formatDate(project.firstAt)} 开始` : ''}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function playSoftChord(context, masterGain, frequencies) {
  const now = context.currentTime

  frequencies.forEach((frequency, index) => {
    const oscillator = context.createOscillator()
    const noteGain = context.createGain()

    oscillator.type = index === 0 ? 'sine' : 'triangle'
    oscillator.frequency.setValueAtTime(frequency, now)
    oscillator.detune.setValueAtTime(index * 3, now)

    noteGain.gain.setValueAtTime(0, now)
    noteGain.gain.linearRampToValueAtTime(0.16, now + 0.8)
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + 4.8)

    oscillator.connect(noteGain)
    noteGain.connect(masterGain)
    oscillator.start(now)
    oscillator.stop(now + 5)
  })
}

function BackgroundMusicControl() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return window.localStorage.getItem(musicPreferenceKey) === 'true'
    } catch {
      return false
    }
  })
  const [isPlaying, setIsPlaying] = useState(false)
  const [needsGesture, setNeedsGesture] = useState(false)
  const musicRef = useRef({
    context: null,
    intervalId: 0,
    masterGain: null,
    chordIndex: 0,
  })

  const stopMusic = () => {
    const currentMusic = musicRef.current

    if (currentMusic.intervalId) {
      window.clearInterval(currentMusic.intervalId)
    }

    if (currentMusic.context) {
      currentMusic.context.close()
    }

    musicRef.current = {
      context: null,
      intervalId: 0,
      masterGain: null,
      chordIndex: 0,
    }
    setIsPlaying(false)
  }

  const startMusic = async () => {
    if (musicRef.current.context) {
      return
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext

    if (!AudioContextClass) {
      setNeedsGesture(true)
      return
    }

    const context = new AudioContextClass()
    const masterGain = context.createGain()

    masterGain.gain.setValueAtTime(0.035, context.currentTime)
    masterGain.connect(context.destination)

    if (context.state === 'suspended') {
      await context.resume()
    }

    if (context.state !== 'running') {
      await context.close()
      throw new Error('需要点击后才能播放音乐')
    }

    const playNextChord = () => {
      const chord = musicChords[musicRef.current.chordIndex % musicChords.length]
      musicRef.current.chordIndex += 1
      playSoftChord(context, masterGain, chord)
    }

    musicRef.current = {
      context,
      intervalId: window.setInterval(playNextChord, 4200),
      masterGain,
      chordIndex: 0,
    }

    playNextChord()
    setIsPlaying(true)
    setNeedsGesture(false)
  }

  useEffect(() => {
    if (!enabled) {
      stopMusic()
      return undefined
    }

    let cancelled = false

    startMusic().catch(() => {
      if (!cancelled) {
        setNeedsGesture(true)
        setIsPlaying(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [enabled])

  useEffect(() => {
    return () => {
      stopMusic()
    }
  }, [])

  const handleToggleMusic = async () => {
    if (isPlaying) {
      stopMusic()
      setEnabled(false)
      setNeedsGesture(false)
      window.localStorage.setItem(musicPreferenceKey, 'false')
      return
    }

    setEnabled(true)
    window.localStorage.setItem(musicPreferenceKey, 'true')

    try {
      await startMusic()
    } catch {
      setNeedsGesture(true)
    }
  }

  return (
    <button
      className={`music-toggle ${isPlaying ? 'is-playing' : ''}`}
      type="button"
      onClick={handleToggleMusic}
      aria-pressed={isPlaying}
    >
      <span className="music-dot" aria-hidden="true"></span>
      {isPlaying ? '暂停音乐' : needsGesture || enabled ? '开启音乐' : '音乐'}
    </button>
  )
}

function App() {
  const [initialLocalData] = useState(() => loadLocalData())
  const [entries, setEntries] = useState(initialLocalData.entries)
  const [projects, setProjects] = useState(initialLocalData.projects)
  const [dataMode, setDataMode] = useState(supabaseEnabled ? 'supabase' : 'local')
  const [activeTag, setActiveTag] = useState('全部')
  const [activeType, setActiveType] = useState('all')
  const [viewMode, setViewMode] = useState('globe')
  const [activeProjectId, setActiveProjectId] = useState('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [editingEntryId, setEditingEntryId] = useState(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [form, setForm] = useState(defaultEntryForm)
  const [projectForm, setProjectForm] = useState(defaultProjectForm)
  const [authForm, setAuthForm] = useState(defaultAuthForm)
  const [authMode, setAuthMode] = useState('signin')
  const [session, setSession] = useState(null)
  const [loadingData, setLoadingData] = useState(supabaseEnabled)
  const [submitting, setSubmitting] = useState(false)
  const [projectSubmitting, setProjectSubmitting] = useState(false)
  const [deletingEntryId, setDeletingEntryId] = useState(null)
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [projectError, setProjectError] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const isUsingSupabase = dataMode === 'supabase'

  useEffect(() => {
    if (!supabaseEnabled) {
      return undefined
    }

    let subscribed = true

    supabase.auth.getSession().then(({ data }) => {
      if (subscribed) {
        setSession(data.session ?? null)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })

    return () => {
      subscribed = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (isUsingSupabase) {
      return
    }

    window.localStorage.setItem(entriesStorageKey, JSON.stringify(entries))
    window.localStorage.setItem(projectsStorageKey, JSON.stringify(projects))
  }, [entries, isUsingSupabase, projects])

  useEffect(() => {
    if (!supabaseEnabled) {
      const localData = loadLocalData()
      setEntries(localData.entries)
      setProjects(localData.projects)
      setDataMode('local')
      setLoadingData(false)
      return
    }

    let cancelled = false

    async function fetchData() {
      setLoadingData(true)

      const [entryResult, projectResult] = await Promise.all([
        supabase.from('entries').select('*').order('created_at', { ascending: false }),
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
      ])

      if (cancelled) {
        return
      }

      if (entryResult.error || projectResult.error) {
        const localData = loadLocalData()
        setEntries(localData.entries)
        setProjects(localData.projects)
        setDataMode('local')
        setStatusMessage('Supabase schema 还没同步完整，已自动切回本地模式。')
      } else {
        setEntries((entryResult.data ?? []).map(toEntry))
        setProjects((projectResult.data ?? []).map(toProject))
        setDataMode('supabase')
        setStatusMessage('')
      }

      setLoadingData(false)
    }

    fetchData()

    return () => {
      cancelled = true
    }
  }, [])

  const projectsById = useMemo(() => {
    return new Map(projects.map((project) => [project.id, project]))
  }, [projects])

  const homeEntries = useMemo(() => {
    return entries.filter((entry) => !entry.projectId)
  }, [entries])

  const availableTags = useMemo(() => {
    const tagSet = new Set(['全部'])

    homeEntries.forEach((entry) => {
      entry.tags.forEach((tag) => {
        if (tag !== '全部' && tag !== '文字' && tag !== '链接') {
          tagSet.add(tag)
        }
      })
    })

    return Array.from(tagSet)
  }, [homeEntries])

  const filteredEntries = useMemo(() => {
    return homeEntries.filter((entry) => {
      const matchesTag = activeTag === '全部' || entry.tags.includes(activeTag)
      const matchesType = activeType === 'all' || entry.type === activeType
      return matchesTag && matchesType
    })
  }, [activeTag, activeType, homeEntries])

  const enrichedProjects = useMemo(() => {
    return projects
      .map((project) => {
        const projectEntries = entries.filter((entry) => entry.projectId === project.id)
        const latestEntries = sortEntries(projectEntries, 'desc')
        const timelineEntries = sortEntries(projectEntries, 'asc')
        const cover =
          latestEntries.find((entry) => entry.type === 'image' && entry.imageUrl) ?? latestEntries[0] ?? null
        const latestAt = latestEntries[0]?.createdAt ?? project.createdAt
        const firstAt = timelineEntries[0]?.createdAt ?? project.createdAt

        return {
          ...project,
          entries: latestEntries,
          timelineEntries,
          cover,
          latestAt,
          firstAt,
        }
      })
      .sort((left, right) => new Date(right.latestAt).getTime() - new Date(left.latestAt).getTime())
  }, [entries, projects])

  const selectedProject = useMemo(() => {
    return enrichedProjects.find((project) => project.id === activeProjectId) ?? null
  }, [activeProjectId, enrichedProjects])

  const composerProject = form.projectId ? projectsById.get(form.projectId) ?? selectedProject : null

  const handleChange = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const handleProjectChange = (field, value) => {
    setProjectForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const handleAuthChange = (field, value) => {
    setAuthForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const closeComposer = () => {
    setComposerOpen(false)
    setEditingEntryId(null)
    setForm(defaultEntryForm)
    setError('')
  }

  const closeProjectModal = () => {
    setProjectModalOpen(false)
    setProjectForm(defaultProjectForm)
    setProjectError('')
  }

  const openComposerForType = (type, projectId = '') => {
    if (isUsingSupabase && !session) {
      setAuthOpen(true)
      return
    }

    setEditingEntryId(null)
    setError('')
    setForm({
      ...defaultEntryForm,
      type,
      projectId,
      createdAt: getTodayInputValue(),
    })
    setComposerOpen(true)
  }

  const openEntryEditor = (entry) => {
    if (isUsingSupabase && !session) {
      setAuthOpen(true)
      return
    }

    setEditingEntryId(entry.id)
    setSelectedEntry(null)
    setError('')
    setForm({
      type: entry.type,
      title: entry.title ?? '',
      content: entry.content ?? '',
      tags: getCustomTags(entry).join(', '),
      linkUrl: entry.linkUrl ?? '',
      file: null,
      projectId: entry.projectId ?? '',
      createdAt: isoToDateInputValue(entry.createdAt),
    })
    setComposerOpen(true)
  }

  const openCreateProject = () => {
    if (isUsingSupabase && !session) {
      setAuthOpen(true)
      return
    }

    setProjectError('')
    setProjectForm(defaultProjectForm)
    setProjectModalOpen(true)
  }

  const handleAuthSubmit = async (event) => {
    event.preventDefault()
    setAuthError('')
    setAuthSuccess('')
    setStatusMessage('')
    setAuthSubmitting(true)

    const payload = {
      email: authForm.email.trim(),
      password: authForm.password,
    }

    try {
      const result =
        authMode === 'signin'
          ? await supabase.auth.signInWithPassword(payload)
          : await supabase.auth.signUp(payload)

      if (result.error) {
        throw result.error
      }

      if (authMode === 'signup' && !result.data.session) {
        setAuthSuccess('注册成功。请先去邮箱点确认链接，然后再回来登录。')
        setAuthMode('signin')
      } else {
        setStatusMessage('登录成功，现在可以开始记录了。')
        setAuthSuccess('')
        setAuthOpen(false)
      }

      setAuthForm(defaultAuthForm)
    } catch (caughtError) {
      const message = caughtError.message || '登录失败，请再试一次。'

      if (message.toLowerCase().includes('email not confirmed')) {
        setAuthError('这个账号还没有完成邮箱确认，请先去邮箱点确认链接。')
      } else {
        setAuthError(message)
      }
    } finally {
      setAuthSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    if (!isUsingSupabase) {
      return
    }

    await supabase.auth.signOut()
    setStatusMessage('已退出登录。')
  }

  const handleCreateProject = async (event) => {
    event.preventDefault()
    setProjectError('')

    const name = projectForm.name.trim()
    const summary = projectForm.summary.trim()

    if (!name) {
      setProjectError('先给项目起个名字吧。')
      return
    }

    setProjectSubmitting(true)

    try {
      const nextProject = normalizeProject({
        id: generateId(),
        userId: session?.user.id ?? '',
        name,
        summary,
        createdAt: new Date().toISOString(),
      })

      if (isUsingSupabase && session) {
        const { data, error: insertError } = await supabase
          .from('projects')
          .insert({
            user_id: session.user.id,
            name: nextProject.name,
            summary: nextProject.summary,
            created_at: nextProject.createdAt,
          })
          .select('*')
          .single()

        if (insertError) {
          throw insertError
        }

        setProjects((current) => sortProjects([toProject(data), ...current]))
        setActiveProjectId(data.id)
      } else {
        setProjects((current) => sortProjects([nextProject, ...current]))
        setActiveProjectId(nextProject.id)
      }

      closeProjectModal()
      setViewMode('projects')
      setStatusMessage('项目已经建好了，现在可以往里面继续上传进展。')
    } catch (caughtError) {
      setProjectError(caughtError.message || '创建项目失败，请再试一次。')
    } finally {
      setProjectSubmitting(false)
    }
  }

  const handleCreateEntry = async (event) => {
    event.preventDefault()
    setError('')
    const title = form.title.trim()
    const isEditingEntry = editingEntryId !== null
    const existingEntry = isEditingEntry ? entries.find((entry) => entry.id === editingEntryId) : null
    const isProjectEntry = Boolean(form.projectId || existingEntry?.projectId)

    if (!form.content.trim() && form.type !== 'image') {
      setError('文字和链接卡片最好带一点你自己的说明。')
      return
    }

    if (form.type === 'image' && !form.file && !existingEntry?.imageUrl) {
      setError('图片卡片需要先选一张图片。')
      return
    }

    if (form.type === 'link' && !form.linkUrl.trim()) {
      setError('链接卡片需要填写网页地址。')
      return
    }

    setSubmitting(true)

    try {
      let imageUrl = ''

      if (form.type === 'image' && form.file) {
        if (isUsingSupabase && session) {
          const safeFileName = sanitizeFileName(form.file.name)
          const filePath = `${session.user.id}/${Date.now()}-${generateId()}-${safeFileName}`
          const { error: uploadError } = await supabase.storage
            .from(storageBucket)
            .upload(filePath, form.file, {
              cacheControl: '3600',
              upsert: false,
            })

          if (uploadError) {
            throw uploadError
          }

          const { data } = supabase.storage.from(storageBucket).getPublicUrl(filePath)
          imageUrl = data.publicUrl
        } else {
          imageUrl = await readFileAsDataUrl(form.file)
        }
      }

      const createdAt = form.createdAt ? dateInputToIso(form.createdAt) : new Date().toISOString()

      const nextEntry = normalizeEntry({
        id: editingEntryId ?? generateId(),
        userId: session?.user.id ?? '',
        type: form.type,
        title,
        content: form.content.trim(),
        linkUrl: form.linkUrl.trim(),
        imageUrl: imageUrl || existingEntry?.imageUrl || '',
        tags: normalizeTags(form.tags, form.type),
        projectId: form.projectId || existingEntry?.projectId || '',
        createdAt,
      })

      if (isUsingSupabase && session) {
        if (isEditingEntry) {
          const { data, error: updateError } = await supabase
            .from('entries')
            .update({
              title: nextEntry.title,
              content: nextEntry.content,
              link_url: nextEntry.linkUrl || null,
              image_url: nextEntry.imageUrl || null,
              tags: nextEntry.tags,
              project_id: nextEntry.projectId || null,
              created_at: nextEntry.createdAt,
            })
            .eq('id', editingEntryId)
            .eq('user_id', session.user.id)
            .select('*')
            .single()

          if (updateError) {
            throw updateError
          }

          setEntries((current) =>
            sortEntries(current.map((entry) => (entry.id === data.id ? toEntry(data) : entry))),
          )
        } else {
          const { data, error: insertError } = await supabase
            .from('entries')
            .insert({
              user_id: session.user.id,
              type: nextEntry.type,
              title: nextEntry.title,
              content: nextEntry.content,
              link_url: nextEntry.linkUrl || null,
              image_url: nextEntry.imageUrl || null,
              tags: nextEntry.tags,
              project_id: nextEntry.projectId || null,
              created_at: nextEntry.createdAt,
            })
            .select('*')
            .single()

          if (insertError) {
            throw insertError
          }

          setEntries((current) => sortEntries([toEntry(data), ...current]))
        }
      } else if (isEditingEntry) {
        setEntries((current) =>
          sortEntries(current.map((entry) => (entry.id === editingEntryId ? nextEntry : entry))),
        )
      } else {
        setEntries((current) => sortEntries([nextEntry, ...current]))
      }

      closeComposer()
      setActiveType('all')
      setActiveTag('全部')

      if (nextEntry.projectId) {
        setViewMode('projects')
        setActiveProjectId(nextEntry.projectId)
      }

      setStatusMessage(
        isEditingEntry
          ? '这条记录已经更新好了。'
          : isProjectEntry
            ? '项目进展已经记下来了。'
            : isUsingSupabase
              ? '首页内容已同步到云端。'
              : '首页内容已保存在当前浏览器。',
      )
    } catch (caughtError) {
      setError(caughtError.message || '保存失败，请再试一次。')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteEntry = async () => {
    if (!selectedEntry) {
      return
    }

    if (!window.confirm('确定删除这条内容吗？删掉后就不会再显示了。')) {
      return
    }

    const entry = selectedEntry
    setDeletingEntryId(entry.id)

    try {
      if (isUsingSupabase && session && entry.userId === session.user.id) {
        const { error: deleteError } = await supabase
          .from('entries')
          .delete()
          .eq('id', entry.id)
          .eq('user_id', session.user.id)

        if (deleteError) {
          throw deleteError
        }

        const storagePath = entry.type === 'image' ? getProjectStoragePath(entry.imageUrl) : ''

        if (storagePath) {
          await supabase.storage.from(storageBucket).remove([storagePath])
        }
      }

      setEntries((current) => current.filter((item) => item.id !== entry.id))
      setSelectedEntry(null)
      setStatusMessage('这条记录已经删掉了。')
    } catch (caughtError) {
      setStatusMessage(caughtError.message || '删除失败了，请再试一次。')
    } finally {
      setDeletingEntryId(null)
    }
  }

  const canManageSelectedEntry =
    !!selectedEntry && (!isUsingSupabase || (!!session && selectedEntry.userId === session.user.id))
  const isEditingComposer = editingEntryId !== null

  return (
    <div className="shell">
      <div className="glow glow-left" aria-hidden="true"></div>
      <div className="glow glow-right" aria-hidden="true"></div>
      <BackgroundMusicControl />

      <header className="topbar">
        <div className="view-switch">
          <button
            className={`toolbar-chip ${viewMode === 'globe' ? 'is-active' : ''}`}
            type="button"
            onClick={() => {
              setViewMode('globe')
              setActiveProjectId('')
            }}
          >
            球体
          </button>
          <button
            className={`toolbar-chip ${viewMode === 'wall' ? 'is-active' : ''}`}
            type="button"
            onClick={() => {
              setViewMode('wall')
              setActiveProjectId('')
            }}
          >
            平铺
          </button>
          <button
            className={`toolbar-chip ${viewMode === 'projects' ? 'is-active' : ''}`}
            type="button"
            onClick={() => setViewMode('projects')}
          >
            项目
          </button>
        </div>

        <div className="topbar-actions">
          {isUsingSupabase ? (
            session ? (
              <>
                <span className="session-chip">{session.user.email}</span>
                <button className="ghost-button" type="button" onClick={handleSignOut}>
                  退出
                </button>
              </>
            ) : (
              <button className="ghost-button" type="button" onClick={() => setAuthOpen(true)}>
                登录
              </button>
            )
          ) : (
            <span className="session-chip">本地模式</span>
          )}

          <div className="quick-actions">
            {viewMode === 'projects' ? (
              activeProjectId ? (
                <>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => openComposerForType('image', activeProjectId)}
                  >
                    上传项目图片
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={() => openComposerForType('text', activeProjectId)}
                  >
                    写项目进展
                  </button>
                </>
              ) : (
                <button className="primary-button" type="button" onClick={openCreateProject}>
                  创建项目
                </button>
              )
            ) : (
              <>
                <button className="primary-button" type="button" onClick={() => openComposerForType('image')}>
                  上传图片
                </button>
                <button className="ghost-button" type="button" onClick={() => openComposerForType('text')}>
                  写文字
                </button>
                <button className="ghost-button" type="button" onClick={() => openComposerForType('link')}>
                  存链接
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="toolbar">
        {viewMode !== 'projects' && (
          <>
            <div className="type-tabs" aria-label="内容类型筛选">
              {[
                { id: 'all', label: '全部' },
                { id: 'image', label: '图片' },
                { id: 'text', label: '文字' },
                { id: 'link', label: '链接' },
              ].map((typeOption) => (
                <button
                  key={typeOption.id}
                  className={`toolbar-chip ${activeType === typeOption.id ? 'is-active' : ''}`}
                  type="button"
                  onClick={() => setActiveType(typeOption.id)}
                >
                  {typeOption.label}
                </button>
              ))}
            </div>

            <div className="tag-strip" aria-label="标签筛选">
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  className={`toolbar-chip ${activeTag === tag ? 'is-active' : ''}`}
                  type="button"
                  onClick={() => setActiveTag(tag)}
                >
                  #{tag}
                </button>
              ))}
            </div>
          </>
        )}

        {statusMessage && <p className="status-line">{statusMessage}</p>}
      </section>

      {loadingData ? (
        <section className="globe-stage stage-placeholder">正在加载内容...</section>
      ) : viewMode === 'projects' ? (
        <ProjectsView
          projects={enrichedProjects}
          selectedProject={selectedProject}
          onSelectProject={setActiveProjectId}
          onBack={() => setActiveProjectId('')}
          onSelectEntry={setSelectedEntry}
          onCreateProject={openCreateProject}
          onCreateEntry={openComposerForType}
        />
      ) : viewMode === 'globe' ? (
        <section className="globe-stage">
          <GlobeScene entries={filteredEntries} onSelect={setSelectedEntry} />
        </section>
      ) : (
        <FlatWall entries={filteredEntries} onSelect={setSelectedEntry} />
      )}

      {authOpen && isUsingSupabase && (
        <div className="overlay" role="presentation" onClick={() => setAuthOpen(false)}>
          <div
            className="modal auth-modal"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <p className="eyebrow">Supabase Auth</p>
                <h2>{authMode === 'signin' ? '登录后开始记录' : '创建你的上传账号'}</h2>
              </div>
              <button className="ghost-button" type="button" onClick={() => setAuthOpen(false)}>
                关闭
              </button>
            </div>

            <form className="composer-form" onSubmit={handleAuthSubmit}>
              <div className="type-picker">
                <button
                  className={`type-choice ${authMode === 'signin' ? 'is-active' : ''}`}
                  type="button"
                  onClick={() => setAuthMode('signin')}
                >
                  登录
                </button>
                <button
                  className={`type-choice ${authMode === 'signup' ? 'is-active' : ''}`}
                  type="button"
                  onClick={() => setAuthMode('signup')}
                >
                  注册
                </button>
              </div>

              <label className="field">
                <span>邮箱</span>
                <input
                  type="email"
                  value={authForm.email}
                  onChange={(event) => handleAuthChange('email', event.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              <label className="field">
                <span>密码</span>
                <input
                  type="password"
                  value={authForm.password}
                  onChange={(event) => handleAuthChange('password', event.target.value)}
                  placeholder="至少 6 位"
                />
              </label>

              {authSuccess && <p className="form-success">{authSuccess}</p>}
              {authError && <p className="form-error">{authError}</p>}

              <div className="form-actions">
                <button className="primary-button" type="submit" disabled={authSubmitting}>
                  {authSubmitting ? '提交中...' : authMode === 'signin' ? '登录' : '注册'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {projectModalOpen && (
        <div className="overlay" role="presentation" onClick={closeProjectModal}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Create Project</p>
                <h2>新建一个独立项目</h2>
              </div>
              <button className="ghost-button" type="button" onClick={closeProjectModal}>
                关闭
              </button>
            </div>

            <form className="composer-form" onSubmit={handleCreateProject}>
              <label className="field">
                <span>项目名称</span>
                <input
                  value={projectForm.name}
                  onChange={(event) => handleProjectChange('name', event.target.value)}
                  placeholder="比如：个人网站改版、旅行计划、作品集整理"
                />
              </label>

              <label className="field">
                <span>项目说明（可选）</span>
                <textarea
                  rows="4"
                  value={projectForm.summary}
                  onChange={(event) => handleProjectChange('summary', event.target.value)}
                  placeholder="简单写一下这个项目要记录什么。"
                ></textarea>
              </label>

              {projectError && <p className="form-error">{projectError}</p>}

              <div className="form-actions">
                <button className="ghost-button" type="button" onClick={closeProjectModal}>
                  取消
                </button>
                <button className="primary-button" type="submit" disabled={projectSubmitting}>
                  {projectSubmitting ? '创建中...' : '创建项目'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {composerOpen && (
        <div className="overlay" role="presentation" onClick={closeComposer}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {form.projectId
                    ? isEditingComposer
                      ? 'Edit Project Progress'
                      : 'Record Project Progress'
                    : isEditingComposer
                      ? 'Edit Home Entry'
                      : 'Create Home Entry'}
                </p>
                <h2>{isEditingComposer ? '编辑这条记录' : composerTypeMeta[form.type].heading}</h2>
                {composerProject && <p className="context-note">当前项目：{composerProject.name}</p>}
                {!composerProject && !isEditingComposer && <p className="context-note">这条内容会显示在首页里。</p>}
              </div>
              <button className="ghost-button" type="button" onClick={closeComposer}>
                关闭
              </button>
            </div>

            <form className="composer-form" onSubmit={handleCreateEntry}>
              <label className="field">
                <span>标题（可选）</span>
                <input
                  value={form.title}
                  onChange={(event) => handleChange('title', event.target.value)}
                  placeholder="想取就写，不写也可以"
                />
              </label>

              {form.type === 'image' && (
                <label className="field">
                  <span>{isEditingComposer ? '图片文件（不选则保留原图）' : '图片文件'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => handleChange('file', event.target.files?.[0] || null)}
                  />
                </label>
              )}

              {form.type === 'link' && (
                <label className="field">
                  <span>网页链接</span>
                  <input
                    type="url"
                    value={form.linkUrl}
                    onChange={(event) => handleChange('linkUrl', event.target.value)}
                    placeholder="https://example.com"
                  />
                </label>
              )}

              <label className="field">
                <span>{form.type === 'text' ? '文字内容' : '说明'}</span>
                <textarea
                  rows="5"
                  value={form.content}
                  onChange={(event) => handleChange('content', event.target.value)}
                  placeholder="写一点只属于你的备注。"
                ></textarea>
              </label>

              <label className="field">
                <span>日期</span>
                <input
                  type="date"
                  value={form.createdAt}
                  onChange={(event) => handleChange('createdAt', event.target.value)}
                />
              </label>

              <label className="field">
                <span>标签</span>
                <input
                  value={form.tags}
                  onChange={(event) => handleChange('tags', event.target.value)}
                  placeholder="开心, 风景, 想记住"
                />
              </label>

              {error && <p className="form-error">{error}</p>}

              <div className="form-actions">
                <button className="ghost-button" type="button" onClick={closeComposer}>
                  取消
                </button>
                <button className="primary-button" type="submit" disabled={submitting}>
                  {submitting
                    ? '保存中...'
                    : isEditingComposer
                      ? '保存修改'
                      : form.projectId
                        ? '记录进展'
                        : '放进首页'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedEntry && (
        <div className="overlay" role="presentation" onClick={() => setSelectedEntry(null)}>
          <div
            className={`lightbox ${selectedEntry.type !== 'image' ? 'lightbox-compact' : ''}`}
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="ghost-button close-lightbox" type="button" onClick={() => setSelectedEntry(null)}>
              关闭
            </button>

            {selectedEntry.type === 'image' && (
              <img src={selectedEntry.imageUrl} alt={getEntryAlt(selectedEntry)} className="lightbox-image" />
            )}

            <div className="lightbox-copy">
              <p className="eyebrow">{formatDate(selectedEntry.createdAt)}</p>
              {getDisplayTitle(selectedEntry) && <h2>{getDisplayTitle(selectedEntry)}</h2>}

              {selectedEntry.projectId && projectsById.get(selectedEntry.projectId) && (
                <button
                  className="project-link-pill"
                  type="button"
                  onClick={() => {
                    setSelectedEntry(null)
                    setViewMode('projects')
                    setActiveProjectId(selectedEntry.projectId)
                  }}
                >
                  所属项目：{projectsById.get(selectedEntry.projectId).name}
                </button>
              )}

              {canManageSelectedEntry && (
                <div className="detail-actions">
                  <button className="ghost-button" type="button" onClick={() => openEntryEditor(selectedEntry)}>
                    编辑记录
                  </button>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={handleDeleteEntry}
                    disabled={deletingEntryId === selectedEntry.id}
                  >
                    {deletingEntryId === selectedEntry.id ? '删除中...' : '删除'}
                  </button>
                </div>
              )}

              {selectedEntry.content && <p className="detail-content">{selectedEntry.content}</p>}

              {selectedEntry.type === 'link' && (
                <a className="link-button" href={selectedEntry.linkUrl} target="_blank" rel="noreferrer">
                  直接打开
                </a>
              )}

              <div className="entry-tags">
                {selectedEntry.tags
                  .filter((tag) => tag !== '全部')
                  .map((tag) => (
                    <button
                      key={tag}
                      className="tag-pill"
                      type="button"
                      onClick={() => {
                        setSelectedEntry(null)
                        setViewMode('wall')
                        setActiveProjectId('')
                        setActiveTag(tag)
                      }}
                    >
                      #{tag}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
