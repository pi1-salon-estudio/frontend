import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Aviso } from '../componentes/Aviso.tsx'
import { BotonGoogle } from '../componentes/BotonGoogle.tsx'
import { enviarRecuperacion, ingresarConCorreo, ingresarConGoogle } from '../firebase/ingresar.ts'
import { desmarcarCierreVoluntario } from '../sesion/cierre-voluntario.ts'
import { destinoPedido } from '../sesion/destino.ts'
import { useSesion } from '../sesion/use-sesion.ts'
import { useTitulo } from '../use-titulo.ts'

type Fase = 'vacio' | 'cargando' | 'error'

export function Ingreso() {
  useTitulo('Ingreso')
  const navigate = useNavigate()
  const location = useLocation()
  const { estado, avisoGoogle, limpiarAvisoGoogle, llegoDeGoogle } = useSesion()
  const [fase, setFase] = useState<Fase>('vacio')
  const [mensaje, setMensaje] = useState('')
  const correoCambiado = correoNuevo(location.state)
  const [correo, setCorreo] = useState(correoCambiado)
  const [contrasena, setContrasena] = useState('')
  const [recordar, setRecordar] = useState(true)
  const [oscuro, setOscuro] = useState(false)
  const [correoEnviado, setCorreoEnviado] = useState(false)
  const [verContrasena, setVerContrasena] = useState(false)
  const [errores, setErrores] = useState<{ correo?: string; contrasena?: string }>({})
  const [foco, setFoco] = useState<{ id: string; marca: number } | null>(null)
  const [ingresoPropio, setIngresoPropio] = useState(false)
  const destino = destinoPedido(location.state)
  const vieneDeCierre =
    esMarca(location.state, 'sesionCerrada') || esMarca(location.state, 'cuentaEliminada') || Boolean(correoCambiado)

  useEffect(() => {
    if (estado.tipo !== 'lista') return
    // Abrir el enlace muestra el ingreso. Solo se sale después de entrar en esta visita.
    if (!ingresoPropio && !llegoDeGoogle) return
    // El cierre deja la sesión un instante: no devolver al panel ni pisar el aviso.
    if (vieneDeCierre && !ingresoPropio) return
    // Una cuenta nueva de Google pasa por el nombre de usuario: se lleva el destino para volver a la sala.
    if (estado.perfilCompleto) navigate(destino, { replace: true })
    else navigate('/registro/usuario', { replace: true, state: { desde: destino } })
  }, [destino, estado, ingresoPropio, llegoDeGoogle, navigate, vieneDeCierre])

  useEffect(() => {
    if (!vieneDeCierre) return
    desmarcarCierreVoluntario()
  }, [vieneDeCierre])

  // El foco se mueve después de que el formulario vuelve a estar habilitado.
  useEffect(() => {
    if (!foco) return
    document.getElementById(foco.id)?.focus()
  }, [foco])

  async function conCorreo(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (fase === 'cargando') return
    setMensaje('')
    limpiarAvisoGoogle()
    // Se valida antes de llamar a Firebase: con campos vacíos no se dice «incorrectos».
    const nuevos: { correo?: string; contrasena?: string } = {}
    if (!correo.trim()) nuevos.correo = 'Escribe tu correo.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) nuevos.correo = 'Escribe un correo válido, por ejemplo nombre@correo.com.'
    if (!contrasena) nuevos.contrasena = 'Escribe tu contraseña.'
    setErrores(nuevos)
    if (nuevos.correo || nuevos.contrasena) {
      setFase('vacio')
      setFoco({ id: nuevos.correo ? 'correo' : 'contrasena', marca: Date.now() })
      return
    }
    setFase('cargando')
    setIngresoPropio(true)
    try {
      await ingresarConCorreo(correo.trim().toLowerCase(), contrasena, recordar)
      setFase('vacio')
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'Correo o contraseña incorrectos')
      setFase('error')
      setFoco({ id: 'contrasena', marca: Date.now() })
    }
  }

  async function conGoogle() {
    if (fase === 'cargando') return
    setMensaje('')
    limpiarAvisoGoogle()
    setFase('cargando')
    setIngresoPropio(true)
    try {
      await ingresarConGoogle(recordar)
      setFase('vacio')
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'No pudimos entrar con Google. Inténtalo de nuevo.')
      setFase('error')
    }
  }

  async function recuperar() {
    if (fase === 'cargando') return
    setMensaje('')
    setCorreoEnviado(false)
    limpiarAvisoGoogle()
    if (!correo.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim())) {
      setErrores({ correo: 'Escribe tu correo para enviarte el enlace.' })
      setFase('vacio')
      setFoco({ id: 'correo', marca: Date.now() })
      return
    }
    setFase('cargando')
    try {
      await enviarRecuperacion(correo.trim().toLowerCase())
      setCorreoEnviado(true)
      setFase('vacio')
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'No pudimos enviar el correo. Inténtalo de nuevo.')
      setFase('error')
    }
  }

  const ocupado = fase === 'cargando' || estado.tipo === 'cargando'
  const sesionCerrada = esMarca(location.state, 'sesionCerrada')
  const cuentaEliminada = esMarca(location.state, 'cuentaEliminada')
  const vieneDePrivada = destinoExplicito(location.state)
  const mensajeVisible = avisoGoogle ?? mensaje
  const errorVisible = Boolean(avisoGoogle) || fase === 'error'

  const claro = !oscuro

  return (
    <div className={`relative min-h-dvh overflow-hidden ${claro ? 'bg-[#eef3fb] text-[#0f172a]' : 'bg-[#0b1220] text-white'}`}>
      <Fondo claro={claro} />
      <button
        type="button"
        aria-pressed={oscuro}
        onClick={() => setOscuro((actual) => !actual)}
        className={`absolute top-5 right-5 z-10 flex size-11 items-center justify-center rounded-full shadow-md ${claro ? 'bg-white/80 text-[#1d4ed8]' : 'bg-white/10 text-white'}`}
      >
        <span className="sr-only">{oscuro ? 'Usar fondo claro' : 'Usar fondo oscuro'}</span>
        {oscuro ? <IconoSol /> : <IconoLuna />}
      </button>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[420px] flex-col items-center justify-center px-6 py-16">
        <Marca />
        <h1 className="mt-6 text-center text-[34px] leading-tight font-bold tracking-tight">Salón de estudio</h1>
        <div aria-live="polite" className="mt-5 w-full">
          {errorVisible && (
            <Aviso tipo={esErrorDeGoogle(mensajeVisible) ? 'informacion' : 'error'} titulo={mensajeVisible} />
          )}
          {estado.tipo === 'error' && <Aviso tipo="error" titulo={estado.mensaje} />}
          {fase !== 'error' && !avisoGoogle && correoEnviado && (
            <Aviso tipo="exito" titulo="Te enviamos un correo">
              Si la cuenta existe, ahí puedes elegir una contraseña nueva.
            </Aviso>
          )}
          {fase !== 'error' && !avisoGoogle && !correoEnviado && cuentaEliminada && (
            <Aviso tipo="exito" titulo="Tu cuenta fue eliminada">
              Tus salas también se borraron.
            </Aviso>
          )}
          {fase !== 'error' && !avisoGoogle && !correoEnviado && correoCambiado && (
            <Aviso tipo="exito" titulo="Guardamos tu nuevo correo">
              Por seguridad, vuelve a entrar con {correoCambiado} y tu contraseña de siempre.
            </Aviso>
          )}
          {fase !== 'error' && !avisoGoogle && !correoEnviado && !cuentaEliminada && sesionCerrada && (
            <Aviso tipo="exito" titulo="Cerraste sesión">
              Para volver, escribe tu correo y contraseña o usa Google.
            </Aviso>
          )}
          {fase !== 'error' && !avisoGoogle && !correoEnviado && !sesionCerrada && vieneDePrivada && (
            <Aviso tipo="informacion" titulo="Inicia sesión para continuar">
              Al entrar te llevamos a la página que querías ver.
            </Aviso>
          )}
          {ocupado && <p className="sr-only">Abriendo tu sesión.</p>}
        </div>
        <form className="mt-6 w-full" aria-busy={ocupado} noValidate onSubmit={conCorreo}>
          <CampoRedondo
            id="correo"
            etiqueta="Correo"
            placeholder="Correo"
            type="email"
            autoComplete="email"
            valor={correo}
            error={errores.correo}
            deshabilitado={ocupado}
            claro={claro}
            icono={<IconoPersona />}
            onChange={setCorreo}
          />
          <CampoRedondo
            id="contrasena"
            etiqueta="Contraseña"
            placeholder="Contraseña"
            type={verContrasena ? 'text' : 'password'}
            autoComplete="current-password"
            valor={contrasena}
            error={errores.contrasena}
            deshabilitado={ocupado}
            claro={claro}
            icono={<IconoCandado />}
            onChange={setContrasena}
            extra={
              <button
                type="button"
                aria-controls="contrasena"
                aria-pressed={verContrasena}
                disabled={ocupado}
                onClick={() => setVerContrasena((actual) => !actual)}
                className={`absolute inset-y-0 right-0 flex w-12 items-center justify-center disabled:opacity-60 ${claro ? 'text-[#64748b]' : 'text-[#cbd5e1]'}`}
              >
                <span className="sr-only">{verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}</span>
                {verContrasena ? <IconoOjoCerrado /> : <IconoOjo />}
              </button>
            }
          />
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={recordar}
                disabled={ocupado}
                onChange={(evento) => setRecordar(evento.target.checked)}
                className="size-4 accent-[#2563eb]"
              />
              Recordarme
            </label>
            <button type="button" disabled={ocupado} onClick={() => void recuperar()} className={`font-semibold disabled:opacity-60 ${claro ? 'text-[#1d4ed8]' : 'text-[#93c5fd]'}`}>
              ¿Olvidaste tu contraseña?
            </button>
          </div>
          <button
            type="submit"
            disabled={ocupado}
            className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-base font-semibold text-white shadow-[0_10px_24px_rgba(37,99,235,0.35)] disabled:opacity-70"
          >
            {fase === 'cargando' ? 'Ingresando…' : 'Ingresar'}
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <div className="my-6 flex w-full items-center gap-3" aria-hidden="true">
          <span className={`h-px flex-1 ${claro ? 'bg-[#cbd5e1]' : 'bg-white/20'}`} />
          <span className={`text-[11px] tracking-[0.14em] ${claro ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>O CONTINÚA CON</span>
          <span className={`h-px flex-1 ${claro ? 'bg-[#cbd5e1]' : 'bg-white/20'}`} />
        </div>
        <div className="w-full">
          <BotonGoogle onClick={() => void conGoogle()} deshabilitado={ocupado} />
        </div>
        <p className={`mt-5 text-center text-sm ${claro ? 'text-[#475569]' : 'text-[#cbd5e1]'}`}>
          ¿No tienes cuenta?{' '}
          <Link to="/registro" className={`font-semibold underline ${claro ? 'text-[#1d4ed8]' : 'text-[#93c5fd]'}`}>
            Regístrate
          </Link>
        </p>
      </div>
    </div>
  )
}

function Fondo({ claro }: { claro: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span className={`absolute -top-16 -left-16 size-56 rounded-full blur-2xl ${claro ? 'bg-[#bfdbfe]' : 'bg-[#1d4ed8]/40'}`} />
      <span className={`absolute top-24 -right-20 size-64 rounded-full blur-3xl ${claro ? 'bg-[#dbeafe]' : 'bg-[#38bdf8]/20'}`} />
      <span className={`absolute -bottom-20 left-1/4 size-72 rounded-full blur-3xl ${claro ? 'bg-[#e0e7ff]' : 'bg-[#1e3a8a]/50'}`} />
    </div>
  )
}

function Marca() {
  return (
    <div className="flex size-28 items-center justify-center rounded-[32px] bg-white/85 shadow-[0_18px_40px_rgba(37,99,235,0.18)] ring-1 ring-white" aria-hidden="true">
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M20 46c2-9 1-16-2-22 6 2 11 8 12 16 1 7-2 12-7 14-2 1-3-2-3-8z" fill="#93c5fd" />
        <path d="M28 48c2-11 0-20-4-28 8 3 15 12 15 22 0 8-4 13-9 14-2 0-3-3-2-8z" fill="#3b82f6" />
        <path d="M38 46c1-9-1-16-4-22 6 3 11 10 11 18 0 7-3 11-7 12-2 0-2-3 0-8z" fill="#1d4ed8" />
      </svg>
    </div>
  )
}

function CampoRedondo({
  id,
  etiqueta,
  placeholder,
  type,
  autoComplete,
  valor,
  error,
  deshabilitado,
  claro,
  icono,
  extra,
  onChange,
}: {
  id: string
  etiqueta: string
  placeholder: string
  type: string
  autoComplete: string
  valor: string
  error?: string
  deshabilitado: boolean
  claro: boolean
  icono: ReactNode
  extra?: ReactNode
  onChange: (valor: string) => void
}) {
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className="mt-4">
      <label htmlFor={id} className="sr-only">
        {etiqueta}
      </label>
      <div className="relative">
        <span className={`pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 ${claro ? 'text-[#64748b]' : 'text-[#cbd5e1]'}`} aria-hidden="true">
          {icono}
        </span>
        <input
          id={id}
          name={id}
          type={type}
          value={valor}
          disabled={deshabilitado}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(evento) => onChange(evento.target.value)}
          className={`h-12 w-full rounded-2xl pr-12 pl-11 text-[15px] shadow-sm disabled:opacity-70 ${claro ? 'border border-[#64748b] bg-white/80 text-[#0f172a] placeholder:text-[#64748b]' : 'border border-white/50 bg-white/10 text-white placeholder:text-[#cbd5e1]'} ${error ? 'border-2 border-aviso' : ''}`}
        />
        {extra}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs leading-4 text-aviso">
          {error}
        </p>
      )}
    </div>
  )
}

function IconoPersona() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" strokeLinecap="round" />
    </svg>
  )
}

function IconoCandado() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="6" y="10" width="12" height="9" rx="2" />
      <path d="M8.5 10V8a3.5 3.5 0 0 1 7 0v2" strokeLinecap="round" />
    </svg>
  )
}

function IconoOjo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  )
}

function IconoOjoCerrado() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 4l18 16" strokeLinecap="round" />
      <path d="M9.5 6.4A10 10 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.8" />
      <path d="M6.1 8.2C3.8 9.8 2 12 2 12s3.5 6 10 6c1.3 0 2.5-.3 3.6-.8" />
    </svg>
  )
}

function IconoLuna() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16 3a8 8 0 1 0 5 13 7 7 0 1 1-5-13z" />
    </svg>
  )
}

function IconoSol() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" strokeLinecap="round" />
    </svg>
  )
}

function esMarca(state: unknown, clave: string): boolean {
  return typeof state === 'object' && state !== null && clave in state && Boolean((state as Record<string, unknown>)[clave])
}

function correoNuevo(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('correoCambiado' in state)) return ''
  return typeof state.correoCambiado === 'string' ? state.correoCambiado : ''
}

function destinoExplicito(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'desde' in state
}

// La cancelación de Google no es un error del usuario: se muestra como información.
function esErrorDeGoogle(mensaje: string): boolean {
  return mensaje.includes('Google')
}
