// Igual que la API: palabras de letras (con tilde y ñ), números o guion bajo, separadas
// por un espacio, empezando con letra, de 3 a 30 caracteres. «JHOnnier Becerra» vale.
const NOMBRE_USUARIO = /^\p{L}[\p{L}\p{N}_]*(?: [\p{L}\p{N}_]+)*$/u
export const AYUDA_NOMBRE_USUARIO =
  'Usa de 3 a 30 caracteres: empieza con una letra y sigue con letras, números, guion bajo o espacios entre palabras.'

// Quita los espacios de los extremos y deja uno solo entre palabras, como la API.
export function normalizarNombreUsuario(valor: string): string {
  return valor.trim().replace(/\s+/gu, ' ')
}

function nombreUsuarioValido(nombre: string): boolean {
  return nombre.length >= 3 && nombre.length <= 30 && NOMBRE_USUARIO.test(nombre)
}
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type DatosRegistro = {
  nombres: string
  apellidos: string
  nombreUsuario: string
  avatar: string
  correo: string
  contrasena: string
}

const ORDEN = ['nombres', 'apellidos', 'nombreUsuario', 'avatar', 'correo', 'contrasena'] as const

export function validarRegistro(datos: DatosRegistro): Record<string, string> {
  const campos: Record<string, string> = {}
  const nombres = datos.nombres.trim()
  const apellidos = datos.apellidos.trim()
  const nombreUsuario = normalizarNombreUsuario(datos.nombreUsuario)
  const avatar = datos.avatar.trim()
  const correo = datos.correo.trim().toLowerCase()
  const contrasena = datos.contrasena

  if (!nombres) campos.nombres = 'Escribe tus nombres.'
  else if (nombres.length > 80) campos.nombres = 'Los nombres no pueden pasar de 80 caracteres.'

  if (!apellidos) campos.apellidos = 'Escribe tus apellidos.'
  else if (apellidos.length > 80) campos.apellidos = 'Los apellidos no pueden pasar de 80 caracteres.'

  if (!nombreUsuario) campos.nombreUsuario = 'Elige un nombre de usuario.'
  else if (!nombreUsuarioValido(nombreUsuario)) campos.nombreUsuario = AYUDA_NOMBRE_USUARIO

  if (!avatar) campos.avatar = 'Elige un avatar.'
  else if (avatar.length > 2000) campos.avatar = 'El avatar es demasiado largo.'

  if (!correo || !CORREO.test(correo) || correo.length > 320) campos.correo = 'Escribe un correo válido.'

  if (contrasena.length < 8) campos.contrasena = 'La contraseña debe tener al menos 8 caracteres.'
  else if (contrasena.length > 64) campos.contrasena = 'La contraseña no puede pasar de 64 caracteres.'

  return campos
}

export function validarCambioPerfil(datos: {
  nombres: string
  apellidos: string
  avatar: string
  nombreUsuario: string
  correo: string
  correoEditable: boolean
}): Record<string, string> {
  const campos: Record<string, string> = {}
  const nombres = datos.nombres.trim()
  const apellidos = datos.apellidos.trim()
  const avatar = datos.avatar.trim()
  const correo = datos.correo.trim().toLowerCase()

  if (!nombres) campos.nombres = 'Escribe tus nombres.'
  else if (nombres.length > 80) campos.nombres = 'Los nombres no pueden pasar de 80 caracteres.'

  if (!apellidos) campos.apellidos = 'Escribe tus apellidos.'
  else if (apellidos.length > 80) campos.apellidos = 'Los apellidos no pueden pasar de 80 caracteres.'

  const nombre = validarNombreUsuario(datos.nombreUsuario)
  if (nombre) campos.nombreUsuario = nombre

  if (!avatar) campos.avatar = 'Elige un avatar.'
  else if (avatar.length > 2000) campos.avatar = 'El avatar es demasiado largo.'

  if (datos.correoEditable && (!correo || !CORREO.test(correo) || correo.length > 320)) {
    campos.correo = 'Escribe un correo válido.'
  }

  return campos
}

export function validarNombreUsuario(nombreUsuario: string): string | null {
  const nombre = normalizarNombreUsuario(nombreUsuario)
  if (!nombre) return 'Elige un nombre de usuario.'
  if (!nombreUsuarioValido(nombre)) return AYUDA_NOMBRE_USUARIO
  return null
}

export function primerCampo(campos: Record<string, string>): (typeof ORDEN)[number] | null {
  return ORDEN.find((clave) => campos[clave]) ?? null
}
