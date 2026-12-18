import { supabase } from './supabase'

export async function getProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function getCampusData() {
  const [roomsResult, bookingsResult, issuesResult, staffResult] = await Promise.all([
    supabase.from('classrooms').select('*, floors(floor_number, buildings(name))'),
    supabase.from('bookings').select('*').order('booking_date', { ascending: false }),
    supabase.from('maintenance_issues').select('*').order('created_at', { ascending: false }),
    supabase.from('maintenance_staff').select('*').order('name'),
  ])
  for (const result of [roomsResult, bookingsResult, issuesResult, staffResult]) {
    if (result.error) throw result.error
  }

  const rooms = roomsResult.data.map((room) => ({
    id: room.id,
    room: room.room_number,
    building: room.floors?.buildings?.name || 'Unknown building',
    floor: room.floors?.floor_number || 1,
    capacity: room.capacity,
    ac: room.ac,
    smartboard: room.smartboard,
    projector: room.projector,
    wifi: room.wifi,
    status: room.restricted ? 'restricted' : 'available',
    other: room.other_facilities || 'Standard facilities',
  }))

  const bookings = bookingsResult.data.map((booking) => {
    const room = rooms.find((item) => item.id === booking.classroom_id)
    return {
      id: booking.id,
      room: room?.room || `Room ${booking.classroom_id}`,
      classroomId: booking.classroom_id,
      date: booking.booking_date,
      start: booking.start_time.slice(0, 5),
      end: booking.end_time.slice(0, 5),
      purpose: booking.purpose,
      students: booking.expected_students,
      representativeName: booking.representative_name,
      registrationNo: booking.registration_no,
      department: booking.department,
      studyYear: booking.study_year,
      facultyName: booking.faculty_name,
      status: booking.status,
      userId: booking.user_id,
    }
  })

  const now = new Date()
  rooms.forEach((room) => {
    if (room.status === 'restricted') return
    const active = bookings.find((booking) => {
      if (booking.classroomId !== room.id || booking.status !== 'confirmed') return false
      const start = new Date(`${booking.date}T${booking.start}:00`)
      const end = new Date(`${booking.date}T${booking.end}:00`)
      return start <= now && now < end
    })
    if (active) {
      room.status = 'occupied'
      return
    }
    const future = bookings.find((booking) => {
      if (booking.classroomId !== room.id || booking.status !== 'confirmed') return false
      return new Date(`${booking.date}T${booking.start}:00`) > now
    })
    if (future) room.status = 'reserved'
  })

  const staffById = new Map(staffResult.data.map((staff) => [staff.id, staff.name]))
  const issues = issuesResult.data.map((issue) => ({
    id: issue.id,
    room: issue.location_text || 'Campus location',
    category: issue.category,
    description: issue.description,
    priority: issue.priority,
    status: issue.status,
    date: new Date(issue.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    assignee: issue.assignee_id ? staffById.get(issue.assignee_id) || `Staff #${issue.assignee_id}` : 'Unassigned',
    assigneeId: issue.assignee_id,
    remarks: issue.resolution_remarks,
    imageUrl: issue.image_url,
  }))

  return { rooms, bookings, issues, staff: staffResult.data }
}

export async function getRoomAvailability(bookingDate, startTime, endTime) {
  const { data, error } = await supabase.rpc('get_classroom_availability', {
    p_booking_date: bookingDate,
    p_start_time: startTime,
    p_end_time: endTime,
  })
  if (error) throw error
  return data || []
}

export async function createBooking({
  classroomId,
  date,
  start,
  end,
  purpose,
  students,
  representativeName,
  registrationNo,
  department,
  studyYear,
  facultyName,
}) {
  const studentDetails = {
    representative_name: representativeName.trim(),
    registration_no: registrationNo.trim(),
    department: department.trim(),
    study_year: studyYear.trim(),
    faculty_name: facultyName.trim(),
  }
  if (Object.values(studentDetails).some(value => !value)) {
    throw new Error('Complete all student details before booking')
  }

  const user = (await supabase.auth.getUser()).data.user
  if (!user) throw new Error('You must be signed in')

  const id = `BK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  const { error } = await supabase.from('bookings').insert({
    id,
    classroom_id: classroomId,
    user_id: user.id,
    booking_date: date,
    start_time: start,
    end_time: end,
    purpose,
    expected_students: Number(students),
    ...studentDetails,
    status: 'confirmed',
  })
  if (error) throw error
  return id
}

export async function cancelBooking(bookingId) {
  const { error } = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId)
  if (error) throw error
}

export async function setClassroomRestricted(classroomId, restricted) {
  const { error } = await supabase.from('classrooms').update({ restricted }).eq('id', classroomId)
  if (error) throw error
}

export async function createClassroom({
  roomNumber,
  buildingName,
  floorNumber,
  capacity,
  ac,
  smartboard,
  projector,
  wifi,
  otherFacilities,
}) {
  const { data: building, error: buildingError } = await supabase
    .from('buildings')
    .select('id')
    .eq('name', buildingName)
    .single()
  if (buildingError) throw buildingError

  const { data: floor, error: floorError } = await supabase
    .from('floors')
    .select('id')
    .eq('building_id', building.id)
    .eq('floor_number', Number(floorNumber))
    .single()
  if (floorError) throw floorError

  const { data, error } = await supabase.from('classrooms').insert({
    room_number: roomNumber,
    floor_id: floor.id,
    capacity: Number(capacity),
    ac,
    smartboard,
    projector,
    wifi,
    other_facilities: otherFacilities || null,
  }).select('*, floors(floor_number, buildings(name))').single()
  if (error) throw error
  return {
    id: data.id,
    room: data.room_number,
    building: data.floors?.buildings?.name || buildingName,
    floor: data.floors?.floor_number || Number(floorNumber),
    capacity: data.capacity,
    ac: data.ac,
    smartboard: data.smartboard,
    projector: data.projector,
    wifi: data.wifi,
    status: data.restricted ? 'restricted' : 'available',
    other: data.other_facilities || 'Standard facilities',
  }
}

export async function createMaintenanceIssue({ location, category, priority, description, imageUrl, imagePublicId }) {
  const user = (await supabase.auth.getUser()).data.user
  if (!user) throw new Error('You must be signed in')

  const id = `MNT-${Math.floor(1000 + Math.random() * 9000)}`
  const { error } = await supabase.from('maintenance_issues').insert({
    id,
    reporter_id: user.id,
    location_text: location,
    category,
    priority,
    description,
    status: 'Reported',
    image_url: imageUrl || null,
    image_public_id: imagePublicId || null,
  })
  if (error) throw error
  return id
}

export async function updateMaintenanceIssue(issueId, { status, assigneeId, priority, remarks }) {
  const update = {}
  if (status) update.status = status
  if (assigneeId !== undefined) update.assignee_id = assigneeId
  if (priority) update.priority = priority
  if (remarks !== undefined) update.resolution_remarks = remarks

  const { error } = await supabase.from('maintenance_issues').update(update).eq('id', issueId)
  if (error) throw error
}
