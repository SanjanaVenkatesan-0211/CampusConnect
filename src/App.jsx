import { useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, Navigate, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Building2, CalendarDays, Wrench, Users, Settings,
  Search, Bell, ChevronDown, Plus, SlidersHorizontal, MapPin,
  Monitor, Wifi, Wind, Presentation, LogOut, ArrowLeft, CheckCircle2,
  AlertTriangle, X, UploadCloud, Sparkles, Mic, MicOff, Volume2
} from 'lucide-react'
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import {
  getProfile, getCampusData, getRoomAvailability, createBooking, cancelBooking, setClassroomRestricted,
  createClassroom, createMaintenanceIssue, updateMaintenanceIssue,
} from './lib/campusService'
import './App.css'

const buildings = [
  { id: 1, name: 'Science & Technology', short: 'ST', floors: 4 },
  { id: 2, name: 'Engineering Block', short: 'EB', floors: 5 },
  { id: 3, name: 'Main Auditorium', short: 'MA', floors: 3 },
]

const seedRooms = [
  { id: 301, room: 'ST-301', building: 'Science & Technology', floor: 3, capacity: 60, ac: true, smartboard: true, projector: true, wifi: true, status: 'available', other: 'Whiteboard, podium' },
  { id: 302, room: 'ST-302', building: 'Science & Technology', floor: 3, capacity: 45, ac: true, smartboard: false, projector: true, wifi: true, status: 'occupied', other: 'Whiteboard' },
  { id: 303, room: 'ST-303', building: 'Science & Technology', floor: 3, capacity: 80, ac: true, smartboard: true, projector: true, wifi: true, status: 'reserved', other: 'Lab benches' },
  { id: 304, room: 'ST-304', building: 'Science & Technology', floor: 3, capacity: 35, ac: false, smartboard: false, projector: true, wifi: true, status: 'restricted', other: 'Under maintenance' },
  { id: 305, room: 'ST-305', building: 'Science & Technology', floor: 3, capacity: 50, ac: true, smartboard: true, projector: false, wifi: true, status: 'available', other: 'Seminar layout' },
  { id: 306, room: 'ST-306', building: 'Science & Technology', floor: 3, capacity: 40, ac: true, smartboard: false, projector: true, wifi: true, status: 'available', other: 'Whiteboard' },
]

const initialBookings = [
  { id: 'BK-2026-1842', room: 'ST-301', date: '2026-12-18', start: '10:00', end: '11:30', purpose: 'Data Structures Lecture', students: 48, status: 'confirmed' },
  { id: 'BK-2026-1829', room: 'ST-305', date: '2026-12-19', start: '14:00', end: '15:30', purpose: 'Project Review', students: 32, status: 'confirmed' },
]

function localDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseSpokenDate(text) {
  const today = new Date()
  const normalized = text.toLowerCase()
  const offset = /\bday after tomorrow\b/.test(normalized) ? 2 : /\btomorrow\b/.test(normalized) ? 1 : 0
  if (offset || /\btoday\b/.test(normalized)) {
    today.setDate(today.getDate() + offset)
    return localDateString(today)
  }

  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const weekdayMatch = normalized.match(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/)
  if (weekdayMatch) {
    const targetDay = weekdayNames.indexOf(weekdayMatch[2])
    let daysAhead = (targetDay - today.getDay() + 7) % 7
    if (weekdayMatch[1] && daysAhead === 0) daysAhead = 7
    today.setDate(today.getDate() + daysAhead)
    return localDateString(today)
  }

  const isoMatch = normalized.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (isoMatch) {
    const date = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
    if (date.getFullYear() === Number(isoMatch[1]) && date.getMonth() === Number(isoMatch[2]) - 1 && date.getDate() === Number(isoMatch[3])) {
      return localDateString(date)
    }
  }

  const months = 'january february march april may june july august september october november december'.split(' ')
  const monthPattern = months.join('|')
  const monthFirst = normalized.match(new RegExp(`\\b(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b`))
  const dayFirst = normalized.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})(?:\\s+(20\\d{2}))?\\b`))
  const dateMatch = monthFirst
    ? { month: months.indexOf(monthFirst[1]), day: Number(monthFirst[2]), year: Number(monthFirst[3]) || today.getFullYear() }
    : dayFirst
      ? { month: months.indexOf(dayFirst[2]), day: Number(dayFirst[1]), year: Number(dayFirst[3]) || today.getFullYear() }
      : null
  if (dateMatch) {
    let date = new Date(dateMatch.year, dateMatch.month, dateMatch.day)
    if (date.getMonth() !== dateMatch.month || date.getDate() !== dateMatch.day) return null
    if (!monthFirst?.[3] && !dayFirst?.[3] && date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
      date = new Date(date.getFullYear() + 1, date.getMonth(), date.getDate())
    }
    return localDateString(date)
  }
  return null
}

function parseSpokenTime(text) {
  const normalized = text.toLowerCase().replace(/\./g, '')
  const twelveHour = normalized.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(a|p)m\b/)
  if (twelveHour) {
    let hour = Number(twelveHour[1]) % 12
    if (twelveHour[3] === 'p') hour += 12
    return `${String(hour).padStart(2, '0')}:${twelveHour[2] || '00'}`
  }
  const twentyFourHour = normalized.match(/\b(?:at\s*)?([01]?\d|2[0-3]):([0-5]\d)\b/)
  if (twentyFourHour) return `${String(Number(twentyFourHour[1])).padStart(2, '0')}:${twentyFourHour[2]}`
  const hourOnly = normalized.match(/\bat\s+(8|9|1[0-9]|20)\b/)
  return hourOnly ? `${String(Number(hourOnly[1])).padStart(2, '0')}:00` : null
}

function getTimeSlots(date) {
  const today = localDateString()
  const currentHour = new Date().getHours()
  return Array.from({ length: 12 }, (_, index) => {
    const hour = index + 8
    return {
      start: `${String(hour).padStart(2, '0')}:00`,
      end: `${String(hour + 1).padStart(2, '0')}:00`,
    }
  }).filter(slot => date !== today || Number(slot.start.slice(0, 2)) > currentHour)
}

function formatTime(time) {
  return new Date(`2000-01-01T${time}:00`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const seedIssues = [
  { id: 'MNT-1048', room: 'ST-304', category: 'Air Conditioning', priority: 'High', status: 'In Progress', date: 'Dec 18, 2026', assignee: 'R. Kumar' },
  { id: 'MNT-1047', room: 'EB-204', category: 'Projector / Smartboard', priority: 'Critical', status: 'Reported', date: 'Dec 18, 2026', assignee: 'Unassigned' },
  { id: 'MNT-1042', room: 'MA-101', category: 'Furniture', priority: 'Medium', status: 'Resolved', date: 'Dec 16, 2026', assignee: 'S. Patel' },
]

function Login({ onLogin }) {
  const [role, setRole] = useState('user')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('demo1234')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    if (isSupabaseConfigured) {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        setError(authError.message)
        setLoading(false)
        return
      }
      const profile = await getProfile(data.user.id)
      const resolvedRole = profile?.role === 'admin' ? 'admin' : 'user'
      onLogin(resolvedRole)
      navigate(resolvedRole === 'admin' ? '/admin' : '/dashboard')
    } else {
      onLogin(role)
      navigate(role === 'admin' ? '/admin' : '/dashboard')
    }
    setLoading(false)
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-mark"><Building2 size={29} /></div>
        <h1>Campus<span>Connect</span></h1>
        <p>Campus Classroom &amp; Maintenance Management</p>
      </section>
      <form className="login-card" onSubmit={submit}>
        <div className="login-heading">
          <span>Welcome back</span>
          <h2>Sign in to your account</h2>
        </div>
        <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@campus.edu" required /></label>
        <label>Password<input type="password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {!isSupabaseConfigured && <label>Sign in as
          <select value={role} onChange={e => setRole(e.target.value)}>
            <option value="user">Class Representative</option>
            <option value="admin">Administrator</option>
          </select>
        </label>}
        {error && <p className="login-error">{error}</p>}
        <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'} <ArrowLeft size={17} style={{ transform: 'rotate(180deg)' }} /></button>
        <p className="demo-note">{isSupabaseConfigured ? 'Supabase authentication enabled' : 'Demo mode: choose a role and sign in'}</p>
      </form>
    </main>
  )
}

function Layout({ role, onLogout, children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const userLinks = [
    ['/dashboard', LayoutDashboard, 'Dashboard'],
    ['/classrooms', Building2, 'Find a Classroom'],
    ['/bookings', CalendarDays, 'My Bookings'],
    ['/report', Wrench, 'Report an Issue'],
  ]
  const adminLinks = [
    ['/admin', LayoutDashboard, 'Dashboard'],
    ['/admin/classrooms', Building2, 'Classrooms'],
    ['/admin/bookings', CalendarDays, 'All Bookings'],
    ['/admin/maintenance', Wrench, 'Maintenance'],
    ['/admin/staff', Users, 'Staff'],
  ]
  const links = role === 'admin' ? adminLinks : userLinks

  return (
    <div className="app-shell">
      <aside className={mobileOpen ? 'sidebar open' : 'sidebar'}>
        <div className="sidebar-brand"><div className="brand-mark small"><Building2 size={20} /></div><strong>Campus<span>Connect</span></strong></div>
        <nav>
          {links.map(([path, Icon, label]) => (
            <NavLink key={path} to={path} onClick={() => setMobileOpen(false)}>
              <Icon size={19} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button><Settings size={19} /> Settings</button>
          <button onClick={onLogout}><LogOut size={19} /> Log out</button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setMobileOpen(!mobileOpen)}>☰</button>
          <div className="search-box"><Search size={17} /><input placeholder="Search classrooms, tickets, bookings..." /></div>
          <button className="icon-btn"><Bell size={19} /><i /></button>
          <div className="profile"><div className="avatar">{role === 'admin' ? 'AD' : 'JS'}</div><div><strong>{role === 'admin' ? 'Admin User' : 'Jordan Smith'}</strong><span>{role === 'admin' ? 'Administrator' : 'Class Representative'}</span></div><ChevronDown size={16} /></div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}

function StatusCard({ icon: Icon, label, value, tone }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={21} /></div><div><span>{label}</span><strong>{value}</strong></div></article>
}

function UserDashboard({ rooms, bookings }) {
  const navigate = useNavigate()
  return <>
    <div className="page-heading"><div><span>Tuesday, December 18</span><h1>Good morning, Jordan</h1></div><button className="primary-btn" onClick={() => navigate('/classrooms')}><Plus size={18} /> Book a classroom</button></div>
    <div className="stats-grid">
      <StatusCard icon={Building2} label="Available now" value={rooms.filter(r => r.status === 'available').length} tone="green" />
      <StatusCard icon={CalendarDays} label="Upcoming bookings" value={bookings.filter(b => b.status === 'confirmed').length} tone="blue" />
      <StatusCard icon={Wrench} label="My open issues" value="2" tone="amber" />
    </div>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Available classrooms</h2><p>Updated just now</p></div><button className="text-btn" onClick={() => navigate('/classrooms')}>View all</button></div>
        <div className="room-list">{rooms.filter(r => r.status === 'available').map(room => <button className="room-row" key={room.id} onClick={() => navigate('/classrooms')}><div className="room-code">{room.room}</div><div className="room-info"><strong>{room.building}</strong><span>Floor {room.floor} · Capacity {room.capacity}</span></div><div className="facility-icons"><Wind size={15} /><Monitor size={15} /><Wifi size={15} /></div><div className="status-pill green">Available</div></button>)}</div>
      </section>
      <section className="panel"><div className="panel-heading"><div><h2>Upcoming bookings</h2><p>Your reservations</p></div></div>
        {bookings.map(b => <div className="booking-mini" key={b.id}><div className="date-box"><strong>{b.date.slice(-2)}</strong><span>DEC</span></div><div><strong>{b.room}</strong><span>{b.start} – {b.end}</span><p>{b.purpose}</p></div></div>)}
        <button className="secondary-btn full" onClick={() => navigate('/bookings')}>View booking history</button>
      </section>
    </div>
  </>
}

function ClassroomThreeView({ building, rooms, floorCount, selectedFloor, selectedDate, activeSlot, onSelectRoom }) {
  const mountRef = useRef(null)
  const controlsRef = useRef(null)
  const onSelectRoomRef = useRef(onSelectRoom)
  const [error, setError] = useState('')

  useEffect(() => {
    onSelectRoomRef.current = onSelectRoom
  }, [onSelectRoom])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return undefined

    let cancelled = false
    let disposeScene = () => {}
    const initializeScene = async () => {
    const [THREE, { OrbitControls }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
    ])
    if (cancelled) return

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      setError('WebGL is unavailable in this browser. Switch back to Cards view to browse classrooms.')
      return
    }

    setError('')
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'three-classroom-canvas'
    renderer.domElement.tabIndex = 0
    renderer.domElement.setAttribute('aria-label', `${building} interactive 3D classroom model. Drag to rotate, scroll to zoom, and click a classroom to view its details.`)
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#edf2f9')
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200)
    const modelHeight = Math.max(floorCount - 1, 0) * 1.8
    camera.position.set(15, modelHeight + 10, 18)
    const target = new THREE.Vector3(0, modelHeight / 2 + 0.6, 0)
    camera.lookAt(target)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = true
    controls.minDistance = 7
    controls.maxDistance = 42
    controls.maxPolarAngle = Math.PI * 0.49
    controls.target.copy(target)
    controls.saveState()
    controlsRef.current = controls

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8794a8, 2.1))
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2)
    keyLight.position.set(8, modelHeight + 14, 10)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    scene.add(keyLight)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0xe7edf5, roughness: 1 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.08
    ground.receiveShadow = true
    scene.add(ground)
    const grid = new THREE.GridHelper(34, 34, 0xc3cedd, 0xd7e0eb)
    grid.position.y = -0.04
    scene.add(grid)

    const roomMeshes = []
    const statusColors = {
      available: '#16a34a',
      occupied: '#dc2626',
      reserved: '#d97706',
      restricted: '#64748b',
      checking: '#64748b',
      unknown: '#64748b',
    }

    const createLabelTexture = (title, subtitle, background, width = 512, height = 192) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      context.fillStyle = '#ffffff'
      context.textAlign = 'center'
      context.font = `bold ${title.length > 18 ? 42 : 52}px Arial`
      context.fillText(title, width / 2, height * 0.45, width - 32)
      if (subtitle) {
        context.font = 'bold 30px Arial'
        context.fillText(subtitle, width / 2, height * 0.76, width - 32)
      }
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      return texture
    }

    const createLabel = (title, subtitle, background, width = 512, height = 192) => {
      const texture = createLabelTexture(title, subtitle, background, width, height)
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
      const sprite = new THREE.Sprite(material)
      sprite.scale.set(width / 128, height / 128, 1)
      return sprite
    }

    const floorNumbers = Array.from({ length: floorCount }, (_, index) => floorCount - index)
    floorNumbers.forEach(floorNumber => {
      const floorY = 0.55 + (floorNumber - 1) * 1.8
      const isSelected = floorNumber === selectedFloor
      const slabSide = new THREE.MeshStandardMaterial({ color: isSelected ? 0xb9b5f6 : 0xb9c5d5, roughness: 0.84 })
      const slabTop = new THREE.MeshStandardMaterial({ color: isSelected ? 0xf0efff : 0xf8fafc, roughness: 0.9 })
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(15, 0.24, 11),
        [slabSide, slabSide, slabTop, slabSide, slabSide, slabSide],
      )
      slab.position.set(0, floorY, 0)
      slab.receiveShadow = true
      scene.add(slab)

      const floorLabel = createLabel(`FLOOR ${floorNumber}`, isSelected ? 'SELECTED' : '', isSelected ? '#5046e5' : '#64748b', 384, 160)
      floorLabel.position.set(-6.3, floorY + 0.7, -4.55)
      floorLabel.scale.set(2.4, 1, 1)
      scene.add(floorLabel)

      const floorRooms = rooms.filter(room => room.floor === floorNumber)
      const columns = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(floorRooms.length * 1.35))))
      const rows = Math.ceil(floorRooms.length / columns)
      floorRooms.forEach((room, index) => {
        const color = statusColors[room.status] || statusColors.unknown
        const sideMaterial = new THREE.MeshStandardMaterial({
          color: new THREE.Color(color).multiplyScalar(0.68),
          roughness: 0.72,
        })
        const topMaterial = new THREE.MeshStandardMaterial({
          map: createLabelTexture(room.room, `${room.status.toUpperCase()} · ${room.capacity} SEATS`, color),
          roughness: 0.82,
        })
        const roomGeometry = new THREE.BoxGeometry(1.7, 0.72, 1.35)
        const roomMesh = new THREE.Mesh(roomGeometry, [
          sideMaterial, sideMaterial, topMaterial, sideMaterial, sideMaterial, sideMaterial,
        ])
        const column = index % columns
        const row = Math.floor(index / columns)
        roomMesh.position.set(
          (column - (columns - 1) / 2) * 2.35,
          floorY + 0.6,
          (row - (rows - 1) / 2) * 2.15,
        )
        roomMesh.castShadow = true
        roomMesh.receiveShadow = true
        roomMesh.userData.room = room
        roomMesh.userData.selectable = room.status !== 'checking' && room.status !== 'unknown'
        scene.add(roomMesh)
        roomMeshes.push(roomMesh)
      })
    })

    const buildingLabel = createLabel(building.toUpperCase(), `${selectedDate} · ${activeSlot ? formatTime(activeSlot) : 'NO TIME'}`, '#172033', 768, 160)
    buildingLabel.position.set(0, modelHeight + 2.7, -5.7)
    buildingLabel.scale.set(4.8, 1, 1)
    scene.add(buildingLabel)

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let hoveredRoom = null
    const setHoveredRoom = nextRoom => {
      if (hoveredRoom === nextRoom) return
      if (hoveredRoom) {
        hoveredRoom.material[2].emissive.setHex(0x000000)
        hoveredRoom.material[2].emissiveIntensity = 0
      }
      hoveredRoom = nextRoom
      if (hoveredRoom) {
        hoveredRoom.material[2].emissive.setHex(0x3322aa)
        hoveredRoom.material[2].emissiveIntensity = 0.22
      }
    }
    const pickRoom = event => {
      const bounds = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      return raycaster.intersectObjects(roomMeshes, false)[0]?.object || null
    }
    const onCanvasClick = event => {
      const roomMesh = pickRoom(event)
      if (roomMesh?.userData.selectable) onSelectRoomRef.current(roomMesh.userData.room)
    }
    const onPointerMove = event => {
      const roomMesh = pickRoom(event)
      const selectableRoom = roomMesh?.userData.selectable ? roomMesh : null
      setHoveredRoom(selectableRoom)
      renderer.domElement.style.cursor = selectableRoom ? 'pointer' : 'grab'
    }
    renderer.domElement.addEventListener('click', onCanvasClick)
    renderer.domElement.addEventListener('pointermove', onPointerMove)

    let animationFrame
    const render = () => {
      animationFrame = window.requestAnimationFrame(render)
      controls.update()
      renderer.render(scene, camera)
    }
    const resize = () => {
      const width = Math.max(container.clientWidth, 1)
      const height = Math.max(container.clientHeight, 420)
      renderer.setSize(width, height)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    resize()
    render()
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    resizeObserver?.observe(container)
    window.addEventListener('resize', resize)
    setError('')

    disposeScene = () => {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      resizeObserver?.disconnect()
      renderer.domElement.removeEventListener('click', onCanvasClick)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      controls.dispose()
      controlsRef.current = null
      const disposedMaterials = new Set()
      scene.traverse(object => {
        object.geometry?.dispose()
        const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : []
        materials.forEach(material => {
          if (!disposedMaterials.has(material)) {
            material.map?.dispose()
            material.dispose()
            disposedMaterials.add(material)
          }
        })
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
    }

    initializeScene().catch(error => {
      if (!cancelled) setError(`Could not load the 3D classroom view: ${error.message}`)
    })
    return () => {
      cancelled = true
      disposeScene()
    }
  }, [building, rooms, floorCount, selectedFloor, selectedDate, activeSlot])

  return <section className="building-3d-scene" aria-label={`${building} interactive 3D classroom view`}>
    <div className="building-3d-heading">
      <div><h2>{building}</h2><p>All floors · availability for {selectedDate} at {activeSlot ? formatTime(activeSlot) : 'no selected time'}</p></div>
      <button className="three-view-reset" type="button" onClick={() => controlsRef.current?.reset()}>Reset view</button>
    </div>
    <p className="three-view-instructions">Drag to rotate · scroll or pinch to zoom · click a room to open its details.</p>
    <div className="three-view-canvas" ref={mountRef} />
    {error && <p className="three-view-error" role="alert">{error}</p>}
  </section>
}

function Classrooms({ rooms, bookings, setBookings }) {
  const [building, setBuilding] = useState('Science & Technology')
  const [floor, setFloor] = useState(3)
  const [classroomView, setClassroomView] = useState('cards')
  const [search, setSearch] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [minimumCapacity, setMinimumCapacity] = useState('')
  const [selected, setSelected] = useState(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [profileDetails, setProfileDetails] = useState({
    fullName: '',
    registrationNo: '',
    department: '',
    studyYear: '',
    facultyName: '',
  })
  const [filters, setFilters] = useState({ ac: false, smartboard: false, projector: false, wifi: false })
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = localDateString()
    return getTimeSlots(today).length ? today : localDateString(new Date(Date.now() + 86400000))
  })
  const [selectedSlot, setSelectedSlot] = useState('')
  const [availabilityResult, setAvailabilityResult] = useState({ key: '', statuses: {} })
  const [availabilityError, setAvailabilityError] = useState('')
  const [matchStudents, setMatchStudents] = useState('30')
  const [matchFacilities, setMatchFacilities] = useState({ ac: false, smartboard: false, projector: false, wifi: false })
  const [smartResult, setSmartResult] = useState(null)
  const [smartSearching, setSmartSearching] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [voiceStatus, setVoiceStatus] = useState('')
  const [voiceTranscript, setVoiceTranscript] = useState('')
  const [voiceAnswer, setVoiceAnswer] = useState('')
  const recognitionRef = useRef(null)
  const timeSlots = useMemo(() => getTimeSlots(selectedDate), [selectedDate])
  const activeSlot = timeSlots.some(slot => slot.start === selectedSlot)
    ? selectedSlot
    : timeSlots[0]?.start || ''
  const availabilityKey = `${selectedDate}:${activeSlot}`
  const activeFilterCount = Object.values(filters).filter(Boolean).length + (Number(minimumCapacity) > 0 ? 1 : 0)
  const voiceSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => () => {
    recognitionRef.current?.abort()
    window.speechSynthesis?.cancel()
  }, [])

  const demoAvailability = useMemo(() => {
    if (isSupabaseConfigured || !activeSlot) return {}
    const end = `${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`
    return Object.fromEntries(rooms.map(room => {
      if (room.status === 'restricted') return [room.id, 'restricted']
      const conflict = bookings.find(booking =>
        (booking.classroomId === room.id || booking.room === room.room) &&
        booking.date === selectedDate && booking.status === 'confirmed' &&
        activeSlot < booking.end && end > booking.start
      )
      if (!conflict) return [room.id, 'available']
      return [room.id, 'reserved']
    }))
  }, [rooms, bookings, selectedDate, activeSlot])

  useEffect(() => {
    if (!isSupabaseConfigured || !activeSlot) return

    let active = true
    const loadAvailability = async () => {
      setAvailabilityError('')
      try {
        const end = `${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`
        const result = await getRoomAvailability(selectedDate, activeSlot, end)
        if (active) setAvailabilityResult({
          key: availabilityKey,
          statuses: Object.fromEntries(result.map(item => [item.classroom_id, item.status])),
        })
      } catch (error) {
        if (active) setAvailabilityError(error.message)
      }
    }
    loadAvailability()
    return () => { active = false }
  }, [activeSlot, availabilityKey, selectedDate, bookings, rooms])

  const filteredBuilding = useMemo(() => rooms.filter(r =>
    r.building === building &&
    r.room.toLowerCase().includes(search.toLowerCase()) &&
    r.capacity >= (Number(minimumCapacity) || 0) &&
    (!filters.ac || r.ac) && (!filters.smartboard || r.smartboard) &&
    (!filters.projector || r.projector) && (!filters.wifi || r.wifi)
  ), [rooms, building, search, filters, minimumCapacity])
  const filtered = useMemo(() => filteredBuilding.filter(room => room.floor === floor), [filteredBuilding, floor])

  const roomsForSlot = useMemo(() => filtered.map(room => ({
    ...room,
    status: !activeSlot
      ? 'unknown'
      : isSupabaseConfigured
        ? availabilityResult.key === availabilityKey
          ? availabilityResult.statuses[room.id] || 'unknown'
          : 'checking'
        : demoAvailability[room.id] || 'unknown',
  })), [filtered, activeSlot, availabilityResult, availabilityKey, demoAvailability])
  const roomsAcrossFloorsForSlot = useMemo(() => filteredBuilding.map(room => ({
    ...room,
    status: !activeSlot
      ? 'unknown'
      : isSupabaseConfigured
        ? availabilityResult.key === availabilityKey
          ? availabilityResult.statuses[room.id] || 'unknown'
          : 'checking'
        : demoAvailability[room.id] || 'unknown',
  })), [filteredBuilding, activeSlot, availabilityResult, availabilityKey, demoAvailability])
  const buildingFloorCount = buildings.find(item => item.name === building)?.floors || 1

  const rankMatches = (matchingRooms) => matchingRooms
    .sort((a, b) => a.capacity - b.capacity || b.id - a.id)
    .slice(0, 3)

  const speakAssistant = (message) => {
    setVoiceAnswer(message)
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.lang = 'en-IN'
    window.speechSynthesis.speak(utterance)
  }

  const getAvailableRoomsForSlot = async (roomList, date, slot) => {
    const end = `${String(Number(slot.slice(0, 2)) + 1).padStart(2, '0')}:00`
    if (isSupabaseConfigured) {
      const result = await getRoomAvailability(date, slot, end)
      const statuses = new Map(result.map(item => [String(item.classroom_id), item.status]))
      return roomList.filter(room => statuses.get(String(room.id)) === 'available')
    }

    return roomList.filter(room => room.status !== 'restricted' && !bookings.some(booking =>
      (booking.classroomId === room.id || booking.room === room.room) &&
      booking.date === date && booking.status === 'confirmed' &&
      slot < booking.end && end > booking.start
    ))
  }

  const findSmartMatch = async ({
    attendeeCount = Number(matchStudents),
    requiredFacilities = Object.keys(matchFacilities).filter(facility => matchFacilities[facility]),
    voiceResponse = false,
    targetDate = selectedDate,
    targetSlot = activeSlot,
    targetBuilding = building,
    allBuildingFloors = false,
  } = {}) => {
    const respond = message => {
      if (!voiceResponse) return
      setVoiceStatus(message)
      speakAssistant(message)
    }

    if (!attendeeCount || attendeeCount < 1) {
      const message = 'Enter a valid student count to get a recommendation.'
      setSmartResult({ type: 'none', message })
      respond(message)
      return
    }

    const searchRooms = voiceResponse
      ? rooms.filter(room => room.building === targetBuilding)
      : filtered
    const suitableRooms = searchRooms.filter(room =>
      room.capacity >= attendeeCount && requiredFacilities.every(facility => room[facility])
    )
    if (!suitableRooms.length) {
      const message = `No room in ${targetBuilding} matches this capacity and facility combination. Try reducing the class size or changing the requirements.`
      setSmartResult({
        type: 'none',
        message,
      })
      respond(message)
      return
    }

    if (voiceResponse) setSmartSearching(true)
    try {
      const currentlyAvailable = voiceResponse
        ? await getAvailableRoomsForSlot(suitableRooms, targetDate, targetSlot)
        : roomsForSlot.filter(room => room.status === 'available' && suitableRooms.some(suitable => suitable.id === room.id))

      if (currentlyAvailable.length) {
        const rankedRooms = rankMatches(currentlyAvailable)
        setSmartResult({ type: 'current', date: targetDate, slot: targetSlot, rooms: rankedRooms })
        const bestRoom = rankedRooms[0]
        if (voiceResponse && allBuildingFloors) setFloor(bestRoom.floor)
        const dateLabel = new Date(`${targetDate}T00:00:00`).toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
        respond(`For ${dateLabel} at ${formatTime(targetSlot)}, I found ${rankedRooms.length} available ${rankedRooms.length === 1 ? 'classroom' : 'classrooms'} in ${targetBuilding}. The best match is ${bestRoom.room}, with ${bestRoom.capacity} seats, on floor ${bestRoom.floor}.`)
        return
      }

      setSmartSearching(true)
      setSmartResult(null)
      const nextDate = localDateString(new Date(new Date(`${targetDate}T00:00:00`).getTime() + 86400000))
      const candidates = [
        ...getTimeSlots(targetDate).filter(slot => slot.start > targetSlot).slice(0, 3).map(slot => ({ date: targetDate, slot })),
        ...getTimeSlots(nextDate).slice(0, 3).map(slot => ({ date: nextDate, slot })),
      ]
      const alternatives = await Promise.all(candidates.map(async candidate => {
        const availableRooms = await getAvailableRoomsForSlot(suitableRooms, candidate.date, candidate.slot.start)
        return {
          ...candidate,
          rooms: rankMatches(availableRooms),
        }
      }))
      const alternative = alternatives.find(candidate => candidate.rooms.length)
      if (alternative) {
        setSmartResult({ type: 'alternative', ...alternative })
        const bestRoom = alternative.rooms[0]
        if (voiceResponse && allBuildingFloors) setFloor(bestRoom.floor)
        respond(`No matching classroom is free at the selected time. The nearest available match is ${bestRoom.room} on ${alternative.date} at ${formatTime(alternative.slot.start)}.`)
      } else {
        const message = `No matching room was found in ${targetBuilding} in the next available slots. Try another date or adjust your requirements.`
        setSmartResult({ type: 'none', message })
        respond(message)
      }
    } catch (error) {
      setToast(`Could not check room availability: ${error.message}`)
      const message = 'Availability could not be checked. Please try again.'
      setSmartResult({ type: 'none', message })
      respond(message)
    } finally {
      setSmartSearching(false)
    }
  }

  const startVoiceAssistant = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceStatus('Voice input is not supported in this browser. Use Chrome or Edge, or choose the date and time and run SmartMatch manually.')
      return
    }

    const recognition = new Recognition()
    recognition.lang = 'en-IN'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onstart = () => {
      setVoiceListening(true)
      setVoiceStatus('Listening… Ask for a room by class size and facilities.')
    }
    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript.trim()
      const normalized = transcript.toLowerCase()
      setVoiceTranscript(transcript)

      const attendeeMatch = normalized.match(/\b(?:capacity|class size|for|accommodate|accommodating)\s*(?:of\s*)?(\d+)\b/) ||
        normalized.match(/\b(\d+)\s+(?:students?|people|attendees|persons?|seats)\b/)
      const attendeeCount = attendeeMatch ? Number(attendeeMatch[1]) : Number(matchStudents)
      const facilityPatterns = {
        ac: /\b(?:ac|air[- ]?conditioning|air[- ]?conditioned)\b/,
        smartboard: /\bsmart[\s-]?boards?\b/,
        projector: /\bprojectors?\b/,
        wifi: /\bwi[\s-]?fi\b/,
      }
      const spokenFacilities = Object.keys(facilityPatterns).filter(facility => facilityPatterns[facility].test(normalized))
      const requestedFacilities = spokenFacilities.length
        ? spokenFacilities
        : Object.keys(matchFacilities).filter(facility => matchFacilities[facility])
      const normalizedBuildingText = normalized.replace(/&/g, 'and')
      const buildingOptions = [
        { name: 'Science & Technology', phrases: ['science and technology', 'science technology', 'science and tech', 's and t'] },
        { name: 'Engineering Block', phrases: ['engineering block', 'engineering'] },
        { name: 'Main Auditorium', phrases: ['main auditorium', 'auditorium', 'main hall'] },
      ]
      const buildingMatch = buildingOptions.find(option => option.phrases.some(phrase => normalizedBuildingText.includes(phrase)))
      const targetBuilding = buildingMatch?.name || building
      const targetDate = parseSpokenDate(normalized) || selectedDate
      const spokenTime = parseSpokenTime(normalized)
      const targetSlots = getTimeSlots(targetDate)
      const targetSlot = spokenTime || (targetSlots.some(slot => slot.start === activeSlot) ? activeSlot : targetSlots[0]?.start)
      const updatedFacilities = Object.fromEntries(Object.keys(matchFacilities).map(facility => [
        facility,
        requestedFacilities.includes(facility),
      ]))
      const dateLabel = new Date(`${targetDate}T00:00:00`).toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })

      setMatchStudents(String(attendeeCount))
      setMatchFacilities(updatedFacilities)
      setBuilding(targetBuilding)
      setSelectedDate(targetDate)
      setSelectedSlot(targetSlot || '')
      setSmartResult(null)
      if (!targetSlots.some(slot => slot.start === targetSlot)) {
        const message = targetSlots.length
          ? `I couldn't find a bookable hourly slot at ${spokenTime ? formatTime(spokenTime) : 'that time'} on ${dateLabel}. Please ask for an available hour, such as 10 AM.`
          : `There are no bookable time slots on ${dateLabel}. Please say another date.`
        setSmartResult({ type: 'none', message })
        setVoiceStatus(message)
        speakAssistant(message)
        return
      }

      setVoiceStatus(`Checking ${attendeeCount} students in ${targetBuilding} for ${dateLabel} at ${formatTime(targetSlot)}…`)
      findSmartMatch({
        attendeeCount,
        requiredFacilities: requestedFacilities,
        voiceResponse: true,
        targetDate,
        targetSlot,
        targetBuilding,
        allBuildingFloors: true,
      })
    }
    recognition.onerror = event => {
      setVoiceListening(false)
      const message = event.error === 'not-allowed'
        ? 'Microphone access was denied. Allow microphone access in your browser settings and try again.'
        : event.error === 'no-speech'
          ? 'I did not hear anything. Try again in a quieter place.'
          : `Voice input failed (${event.error}). Please try again or use the manual controls.`
      setVoiceStatus(message)
    }
    recognition.onend = () => setVoiceListening(false)
    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch (error) {
      setVoiceListening(false)
      setVoiceStatus(`Could not start voice input: ${error.message}`)
    }
  }

  const book = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const start = form.get('start')
    const end = form.get('end')
    if (start >= end) { setToast('End time must be after start time'); return }
    const conflict = bookings.find(b => b.room === selected.room && b.date === form.get('date') && b.status !== 'cancelled' && start < b.end && end > b.start)
    if (conflict) { setToast('This room is already booked during that time'); return }
    let bookingId
    if (isSupabaseConfigured) {
      try {
        bookingId = await createBooking({
          classroomId: selected.id,
          date: form.get('date'),
          start,
          end,
          purpose: form.get('purpose'),
          students: form.get('students'),
          representativeName: profileDetails.fullName,
          registrationNo: profileDetails.registrationNo,
          department: profileDetails.department,
          studyYear: profileDetails.studyYear,
          facultyName: profileDetails.facultyName,
        })
      } catch (error) {
        setToast(error.message.includes('overlap') ? 'This room is already booked during that time' : error.message)
        return
      }
    } else {
      bookingId = `BK-${new Date().getFullYear()}-${Math.floor(2000 + Math.random() * 800)}`
    }
    const confirmedBooking = {
      id: bookingId,
      room: selected.room,
      classroomId: selected.id,
      date: form.get('date'),
      start,
      end,
      purpose: form.get('purpose'),
      students: Number(form.get('students')),
      representativeName: profileDetails.fullName,
      registrationNo: profileDetails.registrationNo,
      department: profileDetails.department,
      studyYear: profileDetails.studyYear,
      facultyName: profileDetails.facultyName,
      status: 'confirmed',
    }
    setBookings(current => [confirmedBooking, ...current])
    const slotEnd = `${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`
    if (form.get('date') === selectedDate && start < slotEnd && end > activeSlot) {
      setAvailabilityResult(current => ({
        key: availabilityKey,
        statuses: {
          ...(current.key === availabilityKey ? current.statuses : {}),
          [selected.id]: 'reserved',
        },
      }))
    }
    setBookingOpen(false)
    setSelected(null)
    setToast(`Booking confirmed for ${selected.room}`)
  }

  return <>
    <div className="page-heading"><div><span>Classroom Availability</span><h1>Find a classroom</h1></div></div>
    {toast && <div className="toast" onClick={() => setToast('')}><CheckCircle2 size={18} />{toast}<X size={15} /></div>}
    <section className="filter-bar">
      <div className="select-field"><label>Building</label><select value={building} onChange={e => { setBuilding(e.target.value); setSmartResult(null) }}>{buildings.map(b => <option key={b.id}>{b.name}</option>)}</select></div>
      <div className="select-field"><label>Floor</label><select value={floor} onChange={e => { setFloor(Number(e.target.value)); setSmartResult(null) }}><option value={3}>3rd Floor</option><option value={2}>2nd Floor</option><option value={1}>1st Floor</option></select></div>
      <div className="select-field grow"><label>Search</label><div className="inline-input"><Search size={16} /><input value={search} onChange={e => { setSearch(e.target.value); setSmartResult(null) }} placeholder="Room number" /></div></div>
      <button className="filter-btn" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={17} /> Filters{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}</button>
    </section>
    {filtersOpen && <section className="advanced-filters">
      <label className="capacity-filter">Minimum seating capacity<input type="number" min="1" value={minimumCapacity} onChange={e => { setMinimumCapacity(e.target.value); setSmartResult(null) }} placeholder="Any capacity" /></label>
      <div className="facility-filter">
        {Object.keys(filters).map(key => <button key={key} className={filters[key] ? 'active' : ''} onClick={() => { setFilters(current => ({ ...current, [key]: !current[key] })); setSmartResult(null) }}>{key === 'ac' ? 'AC' : key === 'smartboard' ? 'Smartboard' : key[0].toUpperCase() + key.slice(1)}</button>)}
        <button className="clear" onClick={() => { setFilters({ ac: false, smartboard: false, projector: false, wifi: false }); setMinimumCapacity(''); setSmartResult(null) }}>Clear all</button>
      </div>
    </section>}
    <section className="slot-panel">
      <div className="slot-heading"><div><strong>Choose a date and time</strong><span>Room availability updates for your selected slot</span></div>
        <label className="slot-date">Booking date<input type="date" min={localDateString()} value={selectedDate} onChange={e => {
          setSmartResult(null)
          setSelectedDate(e.target.value)
          setSelectedSlot(getTimeSlots(e.target.value)[0]?.start || '')
        }} /></label>
      </div>
      {timeSlots.length ? <div className="time-slots">{timeSlots.map(slot => <button key={slot.start} className={activeSlot === slot.start ? 'selected' : ''} onClick={() => { setSelectedSlot(slot.start); setSmartResult(null) }}>{formatTime(slot.start)} – {formatTime(slot.end)}</button>)}</div> :
        <p className="slot-message">No bookable time slots remain today. Choose another date.</p>}
      {availabilityError && <p className="slot-error">Could not load availability: {availabilityError}</p>}
    </section>
    <section className="smart-match-panel">
      <div className="smart-match-heading">
        <div className="smart-match-title">
          <div className="smart-match-icon"><Sparkles size={19} /></div>
          <div><h2>SmartMatch</h2><p>Find the best-fit available room for your class.</p></div>
        </div>
        <button
          className="primary-btn"
          type="button"
          onClick={findSmartMatch}
          disabled={smartSearching || !activeSlot || roomsForSlot.some(room => room.status === 'checking')}
        >
          <Sparkles size={16} />{smartSearching ? 'Finding a match…' : 'Find my best room'}
        </button>
      </div>
      <div className="smart-match-controls">
        <label>Expected students<input type="number" min="1" value={matchStudents} onChange={e => { setMatchStudents(e.target.value); setSmartResult(null) }} /></label>
        <fieldset className="smart-facilities">
          <legend>Must-have facilities</legend>
          {Object.keys(matchFacilities).map(facility => (
            <label key={facility}>
              <input type="checkbox" checked={matchFacilities[facility]} onChange={e => { setMatchFacilities(current => ({ ...current, [facility]: e.target.checked })); setSmartResult(null) }} />
              {facility === 'ac' ? 'AC' : facility === 'wifi' ? 'Wi-Fi' : facility[0].toUpperCase() + facility.slice(1)}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="voice-assistant">
        <button
          className={`voice-button${voiceListening ? ' listening' : ''}`}
          type="button"
          onClick={() => {
            if (voiceListening) {
              recognitionRef.current?.stop()
              setVoiceStatus('Voice search stopped.')
            } else {
              startVoiceAssistant()
            }
          }}
          disabled={smartSearching || !activeSlot || roomsForSlot.some(room => room.status === 'checking')}
          aria-label={voiceListening ? 'Stop voice search' : 'Start voice assistant'}
        >
          {voiceListening ? <MicOff size={17} /> : <Mic size={17} />}
          {voiceListening ? 'Stop listening' : 'Ask by voice'}
        </button>
        <div className="voice-assistant-copy" role="status" aria-live="polite">
          <strong>Voice assistant</strong>
          <p>{voiceStatus || (voiceSupported
            ? 'Try “find a room with capacity 40 in Engineering Block tomorrow at 10 AM”. Voice search checks every floor in that building.'
            : 'Voice input needs a supported browser such as Chrome or Edge. You can still use the date, time, and SmartMatch controls above.')}</p>
          {voiceTranscript && <small>You said: “{voiceTranscript}”</small>}
        </div>
        {voiceAnswer && <button className="voice-repeat" type="button" onClick={() => speakAssistant(voiceAnswer)} aria-label="Repeat the voice assistant response">
          <Volume2 size={16} /> Repeat
        </button>}
      </div>
      {smartResult?.type === 'current' && <div className="smart-results">
        <p className="smart-result-caption">Best matches for {matchStudents} students · {smartResult.date} · {formatTime(smartResult.slot)}</p>
        <div className="smart-room-list">{smartResult.rooms.map((room, index) => (
          <button className="smart-room" key={room.id} onClick={() => setSelected(room)}>
            <span className="smart-rank">{index + 1}</span>
            <span className="smart-room-copy"><strong>{room.room} <small>{index === 0 ? 'Best fit' : 'Good fit'}</small></strong><span>{room.building} · Floor {room.floor} · {room.capacity} seats</span></span>
            <span className="smart-utilization">{Math.round(Number(matchStudents) / room.capacity * 100)}%<small>capacity fit</small></span>
          </button>
        ))}</div>
      </div>}
      {smartResult?.type === 'alternative' && <div className="smart-alternative">
        <div><strong>No suitable room is free in the selected slot.</strong><p>Try {smartResult.date} · {formatTime(smartResult.slot.start)}–{formatTime(smartResult.slot.end)} with {smartResult.rooms[0].room} ({smartResult.rooms[0].capacity} seats).</p></div>
        <button className="secondary-btn" onClick={() => {
          setSelectedDate(smartResult.date)
          setSelectedSlot(smartResult.slot.start)
          setSmartResult(null)
        }}>Use suggested time</button>
      </div>}
      {smartResult?.type === 'none' && <p className="smart-empty">{smartResult.message}</p>}
    </section>
    <div className="classroom-view-toolbar">
      <div><strong>Classroom display</strong><span>3D view shows the whole building; cards stay available as before.</span></div>
      <div className="classroom-view-toggle" role="group" aria-label="Classroom display mode">
        <button type="button" className={classroomView === 'cards' ? 'active' : ''} aria-pressed={classroomView === 'cards'} onClick={() => setClassroomView('cards')}>Cards</button>
        <button type="button" className={classroomView === '3d' ? 'active' : ''} aria-pressed={classroomView === '3d'} onClick={() => setClassroomView('3d')}>3D building</button>
      </div>
    </div>
    <div className="legend"><span><i className="green-dot" />Available for this slot</span><span><i className="red-dot" />Occupied now</span><span><i className="yellow-dot" />Reserved</span><span><i className="grey-dot" />Restricted</span></div>
    {classroomView === 'cards' && <div className="room-grid">
      {roomsForSlot.map(room => <button className={`room-card ${room.status}`} key={room.id} onClick={() => setSelected(room)} disabled={room.status === 'checking' || room.status === 'unknown'}>
        <div className="room-card-top"><strong>{room.room}</strong><span className={`status-pill ${room.status}`}>{room.status === 'checking' ? 'Checking…' : room.status === 'unknown' ? 'Unavailable' : room.status}</span></div>
        <div className="room-card-icon"><Building2 size={34} /></div>
        <div className="room-meta"><span><Users size={15} /> {room.capacity}</span><span><Wind size={15} /> {room.ac ? 'AC' : 'No AC'}</span></div>
      </button>)}
    </div>}
    {classroomView === '3d' && filteredBuilding.length > 0 && <ClassroomThreeView
      building={building}
      rooms={roomsAcrossFloorsForSlot}
      floorCount={buildingFloorCount}
      selectedFloor={floor}
      selectedDate={selectedDate}
      activeSlot={activeSlot}
      onSelectRoom={room => setSelected(room)}
    />}
    {classroomView === 'cards' && !filtered.length && <div className="empty-state"><Building2 size={38} /><h3>No classrooms match</h3><p>Try clearing filters or choosing another floor.</p></div>}
    {classroomView === '3d' && !filteredBuilding.length && <div className="empty-state"><Building2 size={38} /><h3>No classrooms match</h3><p>Try clearing filters or choosing another building.</p></div>}
    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="modal" onClick={e => e.stopPropagation()}>
      <div className="modal-heading"><div><span>{selected.building} · Floor {selected.floor}</span><h2>{selected.room}</h2></div><button onClick={() => setSelected(null)}><X size={20} /></button></div>
      <div className="modal-details"><span><Users /> Capacity <strong>{selected.capacity}</strong></span><span><Wind /> Air conditioning <strong>{selected.ac ? 'Yes' : 'No'}</strong></span><span><Presentation /> Smartboard <strong>{selected.smartboard ? 'Yes' : 'No'}</strong></span><span><Monitor /> Projector <strong>{selected.projector ? 'Yes' : 'No'}</strong></span></div>
      <p className="room-description">{selected.other}</p>
      {selected.status === 'available' ?
        <button className="primary-btn full" onClick={() => setBookingOpen(true)}>Reserve this classroom</button> :
        <div className="restricted-note"><AlertTriangle size={18} /> {selected.status === 'restricted' ? 'This classroom is restricted and cannot be booked.' : `${selected.room} is ${selected.status} for ${formatTime(activeSlot)} – ${formatTime(`${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`)} on ${selectedDate}.`}</div>}
    </section></div>}
    {bookingOpen && <div className="modal-backdrop"><form className="modal" onSubmit={book}>
      <div className="modal-heading"><div><span>New reservation · {formatTime(activeSlot)} – {formatTime(`${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`)}</span><h2>{selected?.room}</h2></div><button type="button" onClick={() => setBookingOpen(false)}><X size={20} /></button></div>
      <div className="form-grid">
        <label>Date<input name="date" type="date" min={localDateString()} defaultValue={selectedDate} required /></label>
        <label>Start time<input name="start" type="time" defaultValue={activeSlot} required /></label>
        <label>End time<input name="end" type="time" defaultValue={`${String(Number(activeSlot.slice(0, 2)) + 1).padStart(2, '0')}:00`} required /></label>
        <label>Expected students<input name="students" type="number" min="1" defaultValue="30" required /></label>
      </div>
      <h3 className="booking-section-title">Class representative details</h3>
      <div className="form-grid">
        <label>Full name<input name="fullName" value={profileDetails.fullName} onChange={e => setProfileDetails(current => ({ ...current, fullName: e.target.value }))} required /></label>
        <label>Registration number<input name="registrationNo" value={profileDetails.registrationNo} onChange={e => setProfileDetails(current => ({ ...current, registrationNo: e.target.value }))} required /></label>
        <label>Department<input name="department" value={profileDetails.department} onChange={e => setProfileDetails(current => ({ ...current, department: e.target.value }))} required /></label>
        <label>Year of study<input name="studyYear" value={profileDetails.studyYear} onChange={e => setProfileDetails(current => ({ ...current, studyYear: e.target.value }))} placeholder="e.g. 2nd Year" required /></label>
        <label>Faculty name<input name="facultyName" value={profileDetails.facultyName} onChange={e => setProfileDetails(current => ({ ...current, facultyName: e.target.value }))} required /></label>
      </div>
      <label>Purpose of booking<textarea name="purpose" placeholder="e.g. Data Structures Lecture" required /></label>
      <button className="primary-btn full" type="submit">Confirm booking</button>
    </form></div>}
  </>
}

function Bookings({ bookings, setBookings }) {
  const cancel = async (id) => {
    if (isSupabaseConfigured) {
      try { await cancelBooking(id) } catch (error) { console.error(error); return }
    }
    setBookings(bookings.map(b => b.id === id ? { ...b, status: 'cancelled' } : b))
  }
  return <>
    <div className="page-heading"><div><span>Reservations</span><h1>My bookings</h1></div></div>
    <section className="panel"><div className="panel-heading"><h2>All reservations</h2><div className="status-pills"><span>Upcoming</span><span>Completed</span><span>Cancelled</span></div></div>
      <div className="table-wrap"><table><thead><tr><th>Booking ID</th><th>Classroom</th><th>Date &amp; time</th><th>Purpose</th><th>Status</th><th /></tr></thead><tbody>
        {bookings.map(b => <tr key={b.id}><td><strong>{b.id}</strong></td><td>{b.room}</td><td>{b.date}<br /><span>{b.start} – {b.end}</span></td><td>{b.purpose}</td><td><span className={`status-pill ${b.status}`}>{b.status}</span></td><td>{b.status === 'confirmed' && <button className="danger-text" onClick={() => cancel(b.id)}>Cancel</button>}</td></tr>)}
      </tbody></table></div>
    </section>
  </>
}

function ReportIssue({ issues, setIssues }) {
  const [preview, setPreview] = useState('')
  const [photo, setPhoto] = useState(null)
  const [toast, setToast] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    let imageUrl = ''
    let imagePublicId = ''
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
    if (photo && cloudName && uploadPreset) {
      const uploadData = new FormData()
      uploadData.append('file', photo)
      uploadData.append('upload_preset', uploadPreset)
      try {
        const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: uploadData })
        if (!response.ok) throw new Error('Cloudinary upload failed')
        const uploaded = await response.json()
        imageUrl = uploaded.secure_url
        imagePublicId = uploaded.public_id
      } catch {
        setToast('Image upload failed')
        return
      }
    }
    if (isSupabaseConfigured) {
      try {
        await createMaintenanceIssue({
          location: form.get('location'),
          category: form.get('category'),
          priority: form.get('priority'),
          description: form.get('description') || 'No additional description provided.',
          imageUrl,
          imagePublicId,
        })
      } catch (error) {
        setToast(error.message)
        return
      }
    } else {
      setIssues([{ id: `MNT-${1050 + issues.length}`, room: form.get('location'), category: form.get('category'), description: form.get('description'), priority: form.get('priority'), status: 'Reported', date: 'Dec 18, 2026', assignee: 'Unassigned', imageUrl: imageUrl || preview }, ...issues])
    }
    event.currentTarget.reset()
    setPreview('')
    setPhoto(null)
    setToast(true)
  }
  return <>
    <div className="page-heading"><div><span>Infrastructure support</span><h1>Report an issue</h1></div></div>
    {toast && <div className="toast"><CheckCircle2 size={18} />Issue submitted successfully<X size={15} onClick={() => setToast(false)} /></div>}
    <div className="report-grid"><form className="panel report-form" onSubmit={submit}>
      <h2>Issue details</h2><div className="form-grid">
        <label>Building<select name="building"><option>Science & Technology</option><option>Engineering Block</option></select></label>
        <label>Floor<select><option>3rd Floor</option><option>2nd Floor</option></select></label>
        <label>Classroom / location<input name="location" placeholder="e.g. ST-304" required /></label>
        <label>Category<select name="category">{['Electrical','Furniture','Air Conditioning','Projector / Smartboard','Internet / Network','Plumbing','Cleanliness','Other'].map(v => <option key={v}>{v}</option>)}</select></label>
        <label>Priority<select name="priority"><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></label>
      </div><label>Description<textarea name="description" placeholder="Describe the issue and any relevant details..." required /></label>
      <label className="upload-box">{preview ? <img src={preview} alt="Preview" /> : <><UploadCloud size={28} /><strong>Upload supporting photograph</strong><span>PNG, JPG or WEBP up to 10 MB</span></>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { if (e.target.files[0]) { setPhoto(e.target.files[0]); setPreview(URL.createObjectURL(e.target.files[0])) } }} /></label>
      <button className="primary-btn" type="submit">Submit report</button>
    </form><section className="panel"><div className="panel-heading"><h2>My reported issues</h2></div>{issues.map(issue => <div className="issue-row" key={issue.id}><div><strong>{issue.id}</strong><span>{issue.room} · {issue.category}</span></div><span className={`priority ${issue.priority.toLowerCase()}`}>{issue.priority}</span><span className={`status-pill ${issue.status.toLowerCase().replace(' ', '-')}`}>{issue.status}</span></div>)}</section></div>
  </>
}

function AdminDashboard({ rooms, issues, bookings }) {
  const navigate = useNavigate()
  const availability = [
    { name: 'Available', value: rooms.filter(r => r.status === 'available').length, color: '#22c55e' },
    { name: 'Occupied', value: rooms.filter(r => r.status === 'occupied').length, color: '#ef4444' },
    { name: 'Reserved', value: rooms.filter(r => r.status === 'reserved').length, color: '#eab308' },
    { name: 'Restricted', value: rooms.filter(r => r.status === 'restricted').length, color: '#94a3b8' },
  ]
  const buildingData = buildings.map(b => ({ name: b.short, bookings: bookings.filter(x => x.room.startsWith(b.short)).length || (b.id === 1 ? 42 : b.id === 2 ? 31 : 18) }))
  return <>
    <div className="page-heading"><div><span>Operations overview</span><h1>Administrator dashboard</h1></div><button className="primary-btn" onClick={() => navigate('/admin/classrooms')}><Plus size={18} /> Add classroom</button></div>
    <div className="stats-grid admin-stats">
      <StatusCard icon={Building2} label="Buildings" value="3" tone="blue" /><StatusCard icon={MapPin} label="Floors" value="12" tone="purple" /><StatusCard icon={Presentation} label="Classrooms" value={rooms.length + 26} tone="green" /><StatusCard icon={CalendarDays} label="Today's bookings" value={bookings.length + 24} tone="amber" />
      <StatusCard icon={AlertTriangle} label="Open complaints" value={issues.filter(i => i.status !== 'Resolved').length + 8} tone="red" /><StatusCard icon={CheckCircle2} label="Resolved" value="38" tone="green" />
    </div>
    <div className="quick-actions"><button onClick={() => navigate('/admin/classrooms')}><Plus />Add classroom</button><button onClick={() => navigate('/admin/bookings')}><CalendarDays />View bookings</button><button onClick={() => navigate('/admin/maintenance')}><Wrench />Maintenance</button><button onClick={() => navigate('/admin/maintenance')}><AlertTriangle />Critical issues</button></div>
    <div className="chart-grid">
      <section className="panel chart-card"><div className="panel-heading"><div><h2>Classroom availability</h2><p>Current distribution</p></div></div><ResponsiveContainer width="100%" height={220}><PieChart><Pie data={availability} dataKey="value" innerRadius={58} outerRadius={82} paddingAngle={3}>{availability.map((entry, i) => <Cell key={i} fill={entry.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer><div className="chart-legend">{availability.map(v => <span key={v.name}><i style={{ background: v.color }} />{v.name} <strong>{v.value}</strong></span>)}</div></section>
      <section className="panel chart-card"><div className="panel-heading"><div><h2>Bookings by building</h2><p>This month</p></div></div><ResponsiveContainer width="100%" height={260}><BarChart data={buildingData}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="bookings" fill="#4f46e5" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></section>
    </div>
  </>
}

function AdminRooms({ rooms, setRooms }) {
  const [modal, setModal] = useState(false)
  const [toast, setToast] = useState('')
  const [buildingName, setBuildingName] = useState(buildings[0].name)
  const [floorNumber, setFloorNumber] = useState(1)
  const floorCount = buildings.find(building => building.name === buildingName)?.floors || 1
  const toggleRestriction = async (room) => {
    if (isSupabaseConfigured) {
      try { await setClassroomRestricted(room.id, room.status !== 'restricted') } catch (error) { setToast(error.message); return }
    }
    setRooms(rooms.map(r => r.id === room.id ? { ...r, status: r.status === 'restricted' ? 'available' : 'restricted' } : r))
    setToast(room.status === 'restricted' ? `${room.room} restriction removed` : `${room.room} restricted`)
  }
  const addRoom = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const newRoom = {
      room: form.get('room').trim(),
      building: buildingName,
      floor: Number(floorNumber),
      capacity: Number(form.get('capacity')),
      ac: form.get('ac') === 'on',
      smartboard: form.get('smartboard') === 'on',
      projector: form.get('projector') === 'on',
      wifi: form.get('wifi') === 'on',
      other: form.get('otherFacilities').trim() || 'Standard facilities',
      status: 'available',
    }
    if (isSupabaseConfigured) {
      try {
        const createdRoom = await createClassroom({
          roomNumber: newRoom.room,
          buildingName: newRoom.building,
          floorNumber: newRoom.floor,
          capacity: newRoom.capacity,
          ac: newRoom.ac,
          smartboard: newRoom.smartboard,
          projector: newRoom.projector,
          wifi: newRoom.wifi,
          otherFacilities: newRoom.other,
        })
        setRooms(current => [...current.filter(room => room.id !== createdRoom.id), createdRoom])
      } catch (error) { setToast(error.message); return }
    } else {
      setRooms(current => [...current, { id: Date.now(), ...newRoom }])
    }
    setModal(false)
    setToast('Classroom registered successfully')
  }
  return <>
    <div className="page-heading"><div><span>Campus resources</span><h1>Classroom management</h1></div><button className="primary-btn" onClick={() => setModal(true)}><Plus size={18} /> Add classroom</button></div>
    {toast && <div className="toast"><CheckCircle2 size={18} />{toast}<X size={15} onClick={() => setToast('')} /></div>}
    <section className="panel"><div className="table-wrap"><table><thead><tr><th>Room</th><th>Building / Floor</th><th>Capacity</th><th>Facilities</th><th>Status</th><th /></tr></thead><tbody>{rooms.map(r => <tr key={r.id}><td><strong>{r.room}</strong></td><td>{r.building}<br /><span>Floor {r.floor}</span></td><td>{r.capacity}</td><td><div className="facility-icons">{r.ac && <Wind size={15} />}{r.smartboard && <Presentation size={15} />}{r.projector && <Monitor size={15} />}{r.wifi && <Wifi size={15} />}</div><span>{r.other}</span></td><td><span className={`status-pill ${r.status}`}>{r.status}</span></td><td><button className={r.status === 'restricted' ? 'text-btn' : 'danger-text'} onClick={() => toggleRestriction(r)}>{r.status === 'restricted' ? 'Remove restriction' : 'Restrict'}</button></td></tr>)}</tbody></table></div></section>
    {modal && <div className="modal-backdrop"><form className="modal" onSubmit={addRoom}>
      <div className="modal-heading"><div><span>New classroom</span><h2>Register room</h2></div><button type="button" onClick={() => setModal(false)}><X /></button></div>
      <div className="form-grid">
        <label>Building<select name="building" value={buildingName} onChange={e => { setBuildingName(e.target.value); setFloorNumber(1) }} required>{buildings.map(building => <option key={building.name} value={building.name}>{building.name}</option>)}</select></label>
        <label>Floor<select name="floor" value={floorNumber} onChange={e => setFloorNumber(Number(e.target.value))} required>{Array.from({ length: floorCount }, (_, index) => <option key={index + 1} value={index + 1}>Floor {index + 1}</option>)}</select></label>
        <label>Room number<input name="room" placeholder="ST-307" required /></label>
        <label>Seating capacity<input name="capacity" type="number" min="1" defaultValue="40" required /></label>
      </div>
      <fieldset className="facility-checks"><legend>Facilities</legend>
        <label><input name="ac" type="checkbox" /> Air conditioning</label>
        <label><input name="smartboard" type="checkbox" /> Smartboard</label>
        <label><input name="projector" type="checkbox" /> Projector</label>
        <label><input name="wifi" type="checkbox" /> Wi-Fi</label>
      </fieldset>
      <label>Other facilities<input name="otherFacilities" placeholder="e.g. Whiteboard, podium" /></label>
      <button className="primary-btn full" type="submit">Register classroom</button>
    </form></div>}
  </>
}

function AdminMaintenance({ issues, setIssues }) {
  const [search, setSearch] = useState('')
  const [selectedIssue, setSelectedIssue] = useState(null)
  const [imageError, setImageError] = useState(false)
  const assign = async (id, assignee) => {
    const status = assignee === 'Unassigned' ? 'Reported' : 'Assigned'
    if (isSupabaseConfigured) {
      const assigneeId = assignee === 'Unassigned' ? null : Number(assignee)
      try { await updateMaintenanceIssue(id, { status, assigneeId }) } catch (error) { console.error(error); return }
    }
    setIssues(issues.map(i => i.id === id ? { ...i, assignee, status } : i))
  }
  const progress = async (id) => {
    const current = issues.find(i => i.id === id)
    const status = current?.status === 'Resolved' ? 'Reported' : current?.status === 'In Progress' ? 'Resolved' : 'In Progress'
    if (isSupabaseConfigured) {
      try { await updateMaintenanceIssue(id, { status, remarks: status === 'Resolved' ? 'Issue resolved by maintenance team.' : undefined }) } catch (error) { console.error(error); return }
    }
    setIssues(issues.map(i => i.id === id ? { ...i, status } : i))
  }
  const filtered = issues.filter(i => i.id.toLowerCase().includes(search.toLowerCase()) || i.room.toLowerCase().includes(search.toLowerCase()))
  return <>
    <div className="page-heading"><div><span>Issue operations</span><h1>Maintenance management</h1></div></div>
    <section className="panel"><div className="maintenance-toolbar"><div className="inline-input"><Search size={16} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search ticket or location" /></div><select><option>All statuses</option><option>Reported</option><option>Assigned</option><option>In Progress</option><option>Resolved</option></select></div><div className="table-wrap"><table><thead><tr><th>Ticket</th><th>Location / category</th><th>Priority</th><th>Status</th><th>Assigned staff</th><th>Actions</th></tr></thead><tbody>{filtered.map(i => <tr key={i.id}><td><strong>{i.id}</strong><br /><span>{i.date}</span></td><td>{i.room}<br /><span>{i.category}</span></td><td><span className={`priority ${i.priority.toLowerCase()}`}>{i.priority}</span></td><td><span className={`status-pill ${i.status.toLowerCase().replace(' ', '-')}`}>{i.status}</span></td><td><select className="staff-select" value={i.assignee} onChange={e => assign(i.id, e.target.value)}><option>Unassigned</option><option>R. Kumar</option><option>S. Patel</option><option>A. Shah</option></select></td><td className="issue-actions"><button className="text-btn" onClick={() => { setSelectedIssue(i); setImageError(false) }}>View details</button><button className="text-btn" onClick={() => progress(i.id)}>{i.status === 'Resolved' ? 'Reopen' : i.status === 'In Progress' ? 'Resolve' : 'Start'}</button></td></tr>)}</tbody></table></div></section>
    {selectedIssue && <div className="modal-backdrop" onClick={() => setSelectedIssue(null)}><section className="modal issue-detail-modal" onClick={e => e.stopPropagation()}>
      <div className="modal-heading"><div><span>Maintenance ticket · {selectedIssue.id}</span><h2>{selectedIssue.category}</h2></div><button onClick={() => setSelectedIssue(null)}><X size={20} /></button></div>
      <div className="issue-detail-meta">
        <div><span>Location</span><strong>{selectedIssue.room}</strong></div>
        <div><span>Priority</span><strong className={`priority ${selectedIssue.priority.toLowerCase()}`}>{selectedIssue.priority}</strong></div>
        <div><span>Status</span><strong>{selectedIssue.status}</strong></div>
        <div><span>Reported</span><strong>{selectedIssue.date}</strong></div>
        <div><span>Assigned staff</span><strong>{selectedIssue.assignee}</strong></div>
      </div>
      <div className="issue-description"><strong>Description</strong><p>{selectedIssue.description || 'No description provided.'}</p></div>
      {selectedIssue.remarks && <div className="issue-description"><strong>Resolution remarks</strong><p>{selectedIssue.remarks}</p></div>}
      <div className="issue-photo"><strong>Supporting photograph</strong>
        {selectedIssue.imageUrl && !imageError
          ? <img src={selectedIssue.imageUrl} alt={`Photograph for ${selectedIssue.id}`} onError={() => setImageError(true)} />
          : <p>{imageError ? 'The uploaded photograph could not be loaded.' : 'No photograph was attached to this issue.'}</p>}
      </div>
    </section></div>}
  </>
}

function AdminBookings({ bookings }) {
  return <><div className="page-heading"><div><span>Campus schedule</span><h1>All bookings</h1></div></div><section className="panel"><div className="table-wrap"><table><thead><tr><th>Booking ID</th><th>Room</th><th>Class representative</th><th>Date &amp; time</th><th>Purpose</th><th>Status</th></tr></thead><tbody>{bookings.map(b => <tr key={b.id}><td><strong>{b.id}</strong></td><td>{b.room}</td><td><strong>{b.representativeName || '—'}</strong><br /><span>{[b.registrationNo, b.department, b.studyYear, b.facultyName].filter(Boolean).join(' · ') || 'Details not provided'}</span></td><td>{b.date}<br /><span>{b.start} – {b.end}</span></td><td>{b.purpose}</td><td><span className={`status-pill ${b.status}`}>{b.status}</span></td></tr>)}</tbody></table></div></section></>
}

function Staff() {
  const staff = [{ name: 'Rajesh Kumar', id: 'STF-101', specialization: 'Electrical · AC', availability: 'Available', workload: 3 }, { name: 'Saanvi Patel', id: 'STF-102', specialization: 'Furniture · Plumbing', availability: 'Available', workload: 2 }, { name: 'Arjun Shah', id: 'STF-103', specialization: 'Network · AV', availability: 'On task', workload: 4 }]
  return <><div className="page-heading"><div><span>Operations team</span><h1>Maintenance staff</h1></div><button className="primary-btn"><Plus size={18} /> Add staff</button></div><div className="staff-grid">{staff.map(s => <article className="panel staff-card" key={s.id}><div className="avatar large">{s.name.split(' ').map(n => n[0]).join('')}</div><div><strong>{s.name}</strong><span>{s.id}</span></div><p>{s.specialization}</p><div className="staff-footer"><span className={s.availability === 'Available' ? 'status-pill available' : 'status-pill in-progress'}>{s.availability}</span><span>{s.workload} active tasks</span></div></article>)}</div></>
}

function SessionLoading() {
  return <main className="session-loading">Restoring your session…</main>
}

function Protected({ role, requiredRole, authLoading, children }) {
  if (authLoading) return <SessionLoading />
  if (!role) return <Navigate to="/login" replace />
  if (requiredRole && role !== requiredRole) return <Navigate to={role === 'admin' ? '/admin' : '/dashboard'} replace />
  return children
}

export default function App() {
  const [role, setRole] = useState(isSupabaseConfigured ? null : localStorage.getItem('campus-role'))
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [rooms, setRooms] = useState(seedRooms)
  const [bookings, setBookings] = useState(initialBookings)
  const [issues, setIssues] = useState(seedIssues)

  useEffect(() => {
    if (!isSupabaseConfigured) return

    const resolveSession = async (session) => {
      if (!session?.user) {
        setRole(null)
        setAuthLoading(false)
        return
      }
      try {
        const profile = await getProfile(session.user.id)
        setRole(profile?.role === 'admin' ? 'admin' : 'user')
      } catch (error) {
        console.error('Could not restore the signed-in user profile:', error)
        setRole(null)
      } finally {
        setAuthLoading(false)
      }
    }

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error
        return resolveSession(data.session)
      })
      .catch(error => {
        console.error('Could not restore the Supabase session:', error)
        setAuthLoading(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => { resolveSession(session) })
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !role) return

    let active = true
    const load = async () => {
      try {
        const data = await getCampusData()
        if (active) {
          setRooms(data.rooms)
          setBookings(data.bookings)
          setIssues(data.issues)
        }
      } catch (error) {
        console.error('Could not load CampusConnect data:', error)
      }
    }
    load()

    const channel = supabase.channel('campusconnect-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classrooms' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'maintenance_issues' }, load)
      .subscribe()

    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [role])

  const login = (nextRole) => { setRole(nextRole); localStorage.setItem('campus-role', nextRole) }
  const logout = async () => {
    if (isSupabaseConfigured) await supabase.auth.signOut()
    setRole(null)
    localStorage.removeItem('campus-role')
  }

  return <BrowserRouter>
    <Routes>
      <Route path="/login" element={authLoading ? <SessionLoading /> : role ? <Navigate to={role === 'admin' ? '/admin' : '/dashboard'} replace /> : <Login onLogin={login} />} />
      <Route path="*" element={authLoading ? <SessionLoading /> : !role ? <Navigate to="/login" replace /> : <Navigate to={role === 'admin' ? '/admin' : '/dashboard'} replace />} />
      <Route path="/dashboard" element={<Protected role={role} requiredRole="user" authLoading={authLoading}><Layout role={role} onLogout={logout}><UserDashboard rooms={rooms} bookings={bookings} /></Layout></Protected>} />
      <Route path="/classrooms" element={<Protected role={role} requiredRole="user" authLoading={authLoading}><Layout role={role} onLogout={logout}><Classrooms rooms={rooms} setRooms={setRooms} bookings={bookings} setBookings={setBookings} /></Layout></Protected>} />
      <Route path="/bookings" element={<Protected role={role} requiredRole="user" authLoading={authLoading}><Layout role={role} onLogout={logout}><Bookings bookings={bookings} setBookings={setBookings} /></Layout></Protected>} />
      <Route path="/report" element={<Protected role={role} requiredRole="user" authLoading={authLoading}><Layout role={role} onLogout={logout}><ReportIssue issues={issues} setIssues={setIssues} /></Layout></Protected>} />
      <Route path="/admin" element={<Protected role={role} requiredRole="admin" authLoading={authLoading}><Layout role={role} onLogout={logout}><AdminDashboard rooms={rooms} issues={issues} bookings={bookings} /></Layout></Protected>} />
      <Route path="/admin/classrooms" element={<Protected role={role} requiredRole="admin" authLoading={authLoading}><Layout role={role} onLogout={logout}><AdminRooms rooms={rooms} setRooms={setRooms} /></Layout></Protected>} />
      <Route path="/admin/bookings" element={<Protected role={role} requiredRole="admin" authLoading={authLoading}><Layout role={role} onLogout={logout}><AdminBookings bookings={bookings} /></Layout></Protected>} />
      <Route path="/admin/maintenance" element={<Protected role={role} requiredRole="admin" authLoading={authLoading}><Layout role={role} onLogout={logout}><AdminMaintenance issues={issues} setIssues={setIssues} /></Layout></Protected>} />
      <Route path="/admin/staff" element={<Protected role={role} requiredRole="admin" authLoading={authLoading}><Layout role={role} onLogout={logout}><Staff /></Layout></Protected>} />
    </Routes>
  </BrowserRouter>
}
