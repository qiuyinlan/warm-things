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

const storageKey = 'warmth-site-entries'

const defaultForm = {
  type: 'image',
  title: '',
  content: '',
  tags: '',
  linkUrl: '',
  file: null,
  createdAt: getTodayInputValue(),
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

const demoEntries = [
  {
    id: 'seed-1',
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
    id: 'seed-2',
    type: 'text',
    title: '今日便签',
    content: '认真生活的奖励，也许就是在某个普通时刻，突然被一阵风、一束光，或者一句话安慰到。',
    tags: ['全部', '文字', '想记住'],
    createdAt: '2026-07-04T05:16:00.000Z',
  },
  {
    id: 'seed-3',
    type: 'link',
    title: '想反复看的摄影灵感',
    content: '这个网站的大图节奏和留白很舒服，适合参考首页图片占比。',
    linkUrl: 'https://photos.sambecker.com',
    tags: ['全部', '链接', '网站灵感'],
    createdAt: '2026-07-03T16:20:00.000Z',
  },
  {
    id: 'seed-4',
    type: 'image',
    title: '想被记住的安静',
    content: '不是每一张图都要热闹，能让人停下来多看两秒就很好。',
    tags: ['全部', '开心', '想记住'],
    createdAt: '2026-07-02T14:20:00.000Z',
    imageUrl: buildDemoArtwork({
      title: 'Quiet Keepsake',
      subtitle: 'Room for your own bright little things.',
      palette: ['#f5cfdb', '#eadfff', '#d9f3ff'],
    }),
  },
  {
    id: 'seed-5',
    type: 'image',
    title: '晚一点也没关系',
    content: '给自己一些缓慢的空间，把喜欢的图、想说的话、想再打开的网站收好。',
    tags: ['全部', '风景', '收藏夹'],
    createdAt: '2026-07-01T19:00:00.000Z',
    imageUrl: buildDemoArtwork({
      title: 'Slow Is Fine',
      subtitle: 'A place that feels kind when you return.',
      palette: ['#c9e4ff', '#dff7ef', '#fff3cb'],
    }),
  },
  {
    id: 'seed-6',
    type: 'text',
    title: '留给未来的自己',
    content: '如果今天有一点点累，就把快乐先寄存在这里，等想看的时候再回来拿。',
    tags: ['全部', '文字', '开心'],
    createdAt: '2026-06-30T11:40:00.000Z',
  },
]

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

function getStoragePathFromPublicUrl(publicUrl) {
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

function sortEntries(entries) {
  return [...entries].sort((left, right) => {
    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  })
}

function loadLocalEntries() {
  try {
    const saved = window.localStorage.getItem(storageKey)
    return saved ? JSON.parse(saved) : demoEntries
  } catch {
    return demoEntries
  }
}

function toEntry(row) {
  return {
    id: row.id,
    userId: row.user_id ?? '',
    type: row.type,
    title: row.title ?? '',
    content: row.content ?? '',
    linkUrl: row.link_url ?? '',
    imageUrl: row.image_url ?? '',
    tags: Array.isArray(row.tags) && row.tags.length > 0 ? row.tags : ['全部'],
    createdAt: row.created_at,
  }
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

function App() {
  const [entries, setEntries] = useState(() => loadLocalEntries())
  const [activeTag, setActiveTag] = useState('全部')
  const [activeType, setActiveType] = useState('all')
  const [viewMode, setViewMode] = useState('globe')
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingEntryId, setEditingEntryId] = useState(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [form, setForm] = useState(defaultForm)
  const [authForm, setAuthForm] = useState(defaultAuthForm)
  const [authMode, setAuthMode] = useState('signin')
  const [session, setSession] = useState(null)
  const [loadingEntries, setLoadingEntries] = useState(supabaseEnabled)
  const [submitting, setSubmitting] = useState(false)
  const [deletingEntryId, setDeletingEntryId] = useState(null)
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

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
    if (supabaseEnabled) {
      return
    }

    window.localStorage.setItem(storageKey, JSON.stringify(entries))
  }, [entries])

  useEffect(() => {
    if (!supabaseEnabled) {
      setEntries(sortEntries(loadLocalEntries()))
      setLoadingEntries(false)
      return
    }

    let cancelled = false

    async function fetchEntries() {
      setLoadingEntries(true)

      const { data, error: fetchError } = await supabase
        .from('entries')
        .select('*')
        .order('created_at', { ascending: false })

      if (cancelled) {
        return
      }

      if (fetchError) {
        setEntries(sortEntries(loadLocalEntries()))
        setStatusMessage('Supabase 还没有配好，先显示本地示例。')
      } else {
        setEntries((data ?? []).map(toEntry))
        setStatusMessage('')
      }

      setLoadingEntries(false)
    }

    fetchEntries()

    return () => {
      cancelled = true
    }
  }, [])

  const availableTags = useMemo(() => {
    const tagSet = new Set(['全部'])

    entries.forEach((entry) => {
      entry.tags.forEach((tag) => {
        if (tag !== '全部' && tag !== '文字' && tag !== '链接') {
          tagSet.add(tag)
        }
      })
    })

    return Array.from(tagSet)
  }, [entries])

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      const matchesTag = activeTag === '全部' || entry.tags.includes(activeTag)
      const matchesType = activeType === 'all' || entry.type === activeType
      return matchesTag && matchesType
    })
  }, [activeTag, activeType, entries])

  const handleChange = (field, value) => {
    setForm((current) => ({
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
    setForm(defaultForm)
    setError('')
  }

  const openComposerForType = (type) => {
    if (supabaseEnabled && !session) {
      setAuthOpen(true)
      return
    }

    setEditingEntryId(null)
    setError('')
    setForm((current) => ({
      ...defaultForm,
      type,
      createdAt: current.createdAt || defaultForm.createdAt,
    }))
    setComposerOpen(true)
  }

  const openTextEditor = (entry) => {
    if (supabaseEnabled && !session) {
      setAuthOpen(true)
      return
    }

    setEditingEntryId(entry.id)
    setError('')
    setSelectedEntry(null)
    setForm({
      type: 'text',
      title: entry.title ?? '',
      content: entry.content ?? '',
      tags: getCustomTags(entry).join(', '),
      linkUrl: '',
      file: null,
      createdAt: isoToDateInputValue(entry.createdAt),
    })
    setComposerOpen(true)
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
        setStatusMessage('登录成功，现在可以上传内容了。')
        setAuthSuccess('')
        setAuthOpen(false)
      }

      setAuthForm(defaultAuthForm)
      if (form.type === '__never__' && isEditingText) {
        setStatusMessage('这段文字已经改好了。')
      }
      if (authMode === '__never__' && isEditingText) {
        setStatusMessage('这段文字已经改好了。')
      }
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
    if (!supabaseEnabled) {
      return
    }

    await supabase.auth.signOut()
    setStatusMessage('已退出登录。')
  }

  const handleCreateEntry = async (event) => {
    event.preventDefault()
    setError('')
    const title = form.title.trim()
    const isEditingText = editingEntryId !== null

    if (!title && form.type === '__never__' && !isEditingText) {
      setError('先给这条内容起一个名字吧。')
      return
    }

    if (!form.content.trim() && form.type !== 'image') {
      setError('文字和链接卡片最好带一点你自己的说明。')
      return
    }

    if (form.type === 'image' && !form.file) {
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
        if (supabaseEnabled && session) {
          const safeFileName = sanitizeFileName(form.file.name)
          const filePath = `${session.user.id}/${Date.now()}-${crypto.randomUUID()}-${safeFileName}`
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

      const nextEntry = {
        id: editingEntryId ?? crypto.randomUUID(),
        userId: session?.user.id ?? '',
        type: form.type,
        title,
        content: form.content.trim(),
        linkUrl: form.linkUrl.trim(),
        imageUrl,
        tags: normalizeTags(form.tags, form.type),
        createdAt,
      }

      if (supabaseEnabled && session) {
        if (isEditingText) {
          const { data, error: updateError } = await supabase
            .from('entries')
            .update({
              title: nextEntry.title,
              content: nextEntry.content,
              tags: nextEntry.tags,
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
              created_at: nextEntry.createdAt,
            })
            .select('*')
            .single()

          if (insertError) {
            throw insertError
          }

          setEntries((current) => [toEntry(data), ...current])
        }
      } else if (isEditingText) {
        setEntries((current) =>
          sortEntries(current.map((entry) => (entry.id === editingEntryId ? nextEntry : entry))),
        )
      } else {
        setEntries((current) => sortEntries([nextEntry, ...current]))
      }

      closeComposer()
      setActiveType('all')
      if (authMode === '__never__' && isEditingText) {
        setStatusMessage('这段文字已经改好了。')
      }
      setActiveTag('全部')
      setStatusMessage(supabaseEnabled ? '内容已同步到云端。' : '内容已保存在当前浏览器。')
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
      if (supabaseEnabled && session && entry.userId === session.user.id) {
        const { error: deleteError } = await supabase
          .from('entries')
          .delete()
          .eq('id', entry.id)
          .eq('user_id', session.user.id)

        if (deleteError) {
          throw deleteError
        }

        const storagePath = entry.type === 'image' ? getStoragePathFromPublicUrl(entry.imageUrl) : ''

        if (storagePath) {
          await supabase.storage.from(storageBucket).remove([storagePath])
        }
      }

      setEntries((current) => current.filter((item) => item.id !== entry.id))
      setSelectedEntry(null)
      setStatusMessage('这条内容已经删掉了。')
    } catch (caughtError) {
      setStatusMessage(caughtError.message || '删除失败了，请再试一次。')
    } finally {
      setDeletingEntryId(null)
    }
  }

  const canManageSelectedEntry =
    !!selectedEntry && (!supabaseEnabled || (!!session && selectedEntry.userId === session.user.id))
  const isEditingComposer = editingEntryId !== null

  return (
    <div className="shell">
      <div className="glow glow-left" aria-hidden="true"></div>
      <div className="glow glow-right" aria-hidden="true"></div>

      <header className="topbar">
        <div className="view-switch">
          <button
            className={`toolbar-chip ${viewMode === 'globe' ? 'is-active' : ''}`}
            type="button"
            onClick={() => setViewMode('globe')}
          >
            球体
          </button>
          <button
            className={`toolbar-chip ${viewMode === 'wall' ? 'is-active' : ''}`}
            type="button"
            onClick={() => setViewMode('wall')}
          >
            平铺
          </button>
        </div>

        <div className="topbar-actions">
          {supabaseEnabled ? (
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
            <button
              className="primary-button"
              type="button"
              onClick={() => openComposerForType('image')}
            >
              上传图片
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => openComposerForType('text')}
            >
              写文字
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => openComposerForType('link')}
            >
              存链接
            </button>
          </div>
        </div>
      </header>

      <section className="toolbar">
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

        {statusMessage && <p className="status-line">{statusMessage}</p>}
      </section>

      {loadingEntries ? (
        <section className="globe-stage stage-placeholder">正在加载内容...</section>
      ) : viewMode === 'globe' ? (
        <section className="globe-stage">
          <GlobeScene entries={filteredEntries} onSelect={setSelectedEntry} />
        </section>
      ) : (
        <FlatWall entries={filteredEntries} onSelect={setSelectedEntry} />
      )}

      {authOpen && supabaseEnabled && (
        <div className="overlay" role="presentation" onClick={() => setAuthOpen(false)}>
          <div className="modal auth-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Supabase Auth</p>
                <h2>{authMode === 'signin' ? '登录后上传' : '创建你的上传账号'}</h2>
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

      {composerOpen && (
        <div className="overlay" role="presentation" onClick={closeComposer}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">{isEditingComposer ? 'Edit your words' : 'Create something warm'}</p>
                <h2>{isEditingComposer ? '改改这段文字' : composerTypeMeta[form.type].heading}</h2>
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
                  <span>图片文件</span>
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
                  {submitting ? '保存中...' : '放进首页'}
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
              {selectedEntry.content && <p className="detail-content">{selectedEntry.content}</p>}

              {canManageSelectedEntry && (
                <div className="detail-actions">
                  {selectedEntry.type === 'text' && (
                    <button className="ghost-button" type="button" onClick={() => openTextEditor(selectedEntry)}>
                      编辑文字
                    </button>
                  )}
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
