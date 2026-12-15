import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'
import { firebaseConfigurado, obtenerAuth } from './cliente.ts'

let llegadaGoogle = false

export function marcarLlegadaGoogle(): void {
  llegadaGoogle = true
}

export function desmarcarLlegadaGoogle(): void {
  llegadaGoogle = false
}

export function hayLlegadaGoogle(): boolean {
  return llegadaGoogle
}

const CREDENCIAL_INVALIDA = new Set([
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
])

export class ErrorIngreso extends Error {
  readonly codigo: string

  constructor(mensaje: string, codigo: string) {
    super(mensaje)
    this.name = 'ErrorIngreso'
    this.codigo = codigo
  }
}

export async function enviarRecuperacion(correo: string): Promise<void> {
  try {
    await sendPasswordResetEmail(obtenerAuth(), correo)
  } catch (error) {
    const codigo = codigoDe(error)
    if (codigo === 'auth/user-not-found') return
    throw new ErrorIngreso(mensajeDeIngreso(error), codigo)
  }
}

export async function ingresarConGoogle(recordar = true): Promise<void> {
  const proveedor = new GoogleAuthProvider()
  proveedor.setCustomParameters({ prompt: 'select_account' })
  const auth = obtenerAuth()
  marcarLlegadaGoogle()
  try {
    await setPersistence(auth, recordar ? browserLocalPersistence : browserSessionPersistence)
    // Con la ventana, Firebase pregunta una y otra vez si sigue abierta, y la política
    // COOP de la página de Google hace que Chrome lo marque como error en la consola
    // (hallazgo D7 del sprint 6). La redirección no tiene ese problema, pero solo vuelve
    // con sesión si el dominio de autenticación es el mismo de la app: en noviembre
    // volvía a Ingreso sin sesión porque era firebaseapp.com y el navegador separa su
    // almacenamiento. vercel.json reenvía /__/auth a Firebase para que eso funcione.
    // Mientras VITE_FIREBASE_AUTH_DOMAIN no sea el dominio de la app, se usa la ventana.
    if (usaRedireccion(auth.config.authDomain)) {
      await signInWithRedirect(auth, proveedor)
      return
    }
    await signInWithPopup(auth, proveedor)
  } catch (error) {
    desmarcarLlegadaGoogle()
    throw new ErrorIngreso(mensajeDeIngreso(error), codigoDe(error))
  }
}

export function usaRedireccion(authDomain: string | undefined, host = window.location.host): boolean {
  return Boolean(authDomain) && authDomain === host
}

export async function cerrarAuth(): Promise<void> {
  if (!firebaseConfigurado()) return
  await signOut(obtenerAuth())
}

export async function tokenActual(forzar = false): Promise<string> {
  const usuario = firebaseConfigurado() ? obtenerAuth().currentUser : null
  if (!usuario) throw new ErrorIngreso('Inicia sesión para continuar.', 'auth/no-sesion')
  return usuario.getIdToken(forzar)
}

export async function ingresarConCorreo(correo: string, contrasena: string, recordar = true): Promise<void> {
  const auth = obtenerAuth()
  try {
    await setPersistence(auth, recordar ? browserLocalPersistence : browserSessionPersistence)
    await signInWithEmailAndPassword(auth, correo, contrasena)
  } catch (error) {
    const codigo = codigoDe(error)
    if (
      codigo === 'auth/network-request-failed' ||
      codigo === 'auth/too-many-requests' ||
      codigo === 'auth/operation-not-allowed'
    ) {
      throw new ErrorIngreso(mensajeDeIngreso(error), codigo)
    }
    throw new ErrorIngreso('Correo o contraseña incorrectos', codigo)
  }
}

export function mensajeDeIngreso(error: unknown): string {
  const codigo = codigoDe(error)
  if (CREDENCIAL_INVALIDA.has(codigo)) return 'Correo o contraseña incorrectos'
  if (
    codigo === 'auth/popup-closed-by-user' ||
    codigo === 'auth/cancelled-popup-request' ||
    codigo === 'auth/redirect-cancelled-by-user'
  ) {
    return 'No terminaste el ingreso con Google. Puedes intentarlo otra vez o entrar con tu correo.'
  }
  if (codigo === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo de nuevo.'
  }
  if (codigo === 'auth/too-many-requests') {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
  }
  if (codigo === 'auth/network-request-failed') {
    return 'No pudimos conectar con el servicio de ingreso. Revisa tu conexión e inténtalo de nuevo.'
  }
  if (codigo === 'auth/operation-not-allowed') {
    return 'El ingreso con correo no está disponible en este momento. Intenta con Google o vuelve más tarde.'
  }
  return 'No pudimos iniciar la sesión. Inténtalo de nuevo.'
}

function codigoDe(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) return String(error.code)
  return ''
}
