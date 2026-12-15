export function hasCapability(user, capability) {
  return Array.isArray(user?.capabilities) && user.capabilities.includes(capability)
}

export function roleLabel(user) {
  return user?.display_role || ({
    admin: 'Admin',
    manager: 'Manager',
    technician: 'Technician',
    teacher: 'Teacher',
    student: 'Student',
  }[user?.application_role || user?.role] || 'Student')
}
