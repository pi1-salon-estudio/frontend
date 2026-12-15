import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ENLACES_PASO_USUARIO, ENLACES_PRIVADOS, ENLACES_PUBLICOS } from '../navegacion.ts'
import { useSesion } from '../sesion/use-sesion.ts'

type MarcoProps = {
  children: ReactNode
}

function menuGuardado(): boolean {
  try {
    const guardado = localStorage.getItem('menu-plegado')
    if (guardado !== null) return guardado === '1'
  } catch {
    // Sin almacenamiento se decide por el ancho.
  }
  // En el celular el menú abierto ocupaba toda la primera pantalla (revisión final, S6-C04):
  // empieza plegado si la persona no ha elegido otra cosa.
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
}

export function Marco({ children }: MarcoProps) {
  const { pathname } = useLocation()
  const { estado } = useSesion()
  const primera = useRef(true)
  const perfil = estado.tipo === 'lista' ? estado.perfil : null
  const conSesion = estado.tipo === 'lista' && estado.perfilCompleto
  // Con sesión pero sin nombre de usuario (Google, primer ingreso) no se ofrecen Ingreso ni Registro:
  // la persona ya entró y su única salida es terminar o cancelar el paso.
  const sinNombreUsuario = estado.tipo === 'lista' && !estado.perfilCompleto
  const enlaces = conSesion ? ENLACES_PRIVADOS : sinNombreUsuario ? ENLACES_PASO_USUARIO : ENLACES_PUBLICOS
  const esIngreso = pathname === '/' || pathname === '/ingreso'
  const esSala = pathname.startsWith('/salas/')
  const [plegado, setPlegado] = useState(menuGuardado)

  function alternarMenu() {
    setPlegado((actual) => {
      const siguiente = !actual
      try {
        localStorage.setItem('menu-plegado', siguiente ? '1' : '0')
      } catch {
        // Si el navegador bloquea el almacenamiento, el menú igual se pliega en esta visita.
      }
      return siguiente
    })
  }

  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    document.getElementById('contenido')?.focus()
  }, [pathname])

  if (esIngreso || esSala) {
    return (
      <>
        <a
          href="#contenido"
          className="absolute top-2 left-2 z-10 -translate-y-[150%] rounded-lg bg-pino px-3 py-2 text-white focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <main id="contenido" tabIndex={-1} className="min-h-dvh">
          {children}
        </main>
      </>
    )
  }

  const ancho = pathname === '/panel' ? 'max-w-6xl' : 'max-w-[760px]'

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-[#d7e6fb] md:flex-row">
      <a
        href="#contenido"
        className="absolute top-2 left-2 z-10 -translate-y-[150%] rounded-lg bg-white px-3 py-2 font-semibold text-[#1e3a8a] focus:translate-y-0"
      >
        Saltar al contenido
      </a>
      <aside
        className={
          plegado
            ? 'flex w-full shrink-0 flex-row items-center bg-[#1e3a8a] px-4 py-3 text-white md:sticky md:top-0 md:h-dvh md:w-auto md:flex-col md:justify-start md:px-3 md:py-6'
            : 'flex w-full shrink-0 flex-col bg-[#1e3a8a] px-5 py-6 text-white md:sticky md:top-0 md:h-dvh md:w-72 md:px-5 md:py-8'
        }
      >
        {!plegado && (
          <div>
            <p className="text-[22px] leading-tight font-bold tracking-tight">Salón de estudio</p>
            <p className="mt-2 text-[13px] text-white/85">Tu grupo. Tu sala.</p>
          </div>
        )}
        <button
          type="button"
          aria-expanded={!plegado}
          aria-controls="menu-principal"
          onClick={alternarMenu}
          className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-white/40 bg-white/15 px-3 text-sm font-semibold text-white focus-visible:outline-white ${plegado ? '' : 'mt-5 w-full'}`}
        >
          {plegado ? 'Mostrar menú' : 'Ocultar menú'}
        </button>
        <nav id="menu-principal" aria-label="Principal" className={plegado ? 'hidden' : 'mt-8'} hidden={plegado}>
          <ul className="flex flex-col gap-2">
            {enlaces.map((enlace) => (
              <li key={enlace.to}>
                <NavLink
                  to={enlace.to}
                  end={enlace.end}
                  className={({ isActive }) =>
                    isActive
                      ? 'flex h-11 items-center justify-between rounded-xl bg-white px-3.5 text-[15px] font-semibold text-[#1e3a8a] shadow-sm focus-visible:outline-white'
                      : 'flex h-11 items-center justify-between rounded-xl border border-white/25 bg-white/10 px-3.5 text-[15px] font-semibold text-white hover:bg-white/20 focus-visible:outline-white'
                  }
                >
                  {({ isActive }) => (
                    <>
                      {enlace.etiqueta}
                      {isActive ? (
                        <span aria-hidden="true" className="text-xs font-semibold">
                          Actual
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {perfil && !plegado && (
          <div className="mt-8 border-t border-white/20 pt-5 md:mt-auto">
            <p className="text-sm font-semibold">
              {perfil.nombres} {perfil.apellidos}
            </p>
            <p className="text-[13px] text-white/85">{perfil.nombreUsuario}</p>
          </div>
        )}
      </aside>
      <main id="contenido" tabIndex={-1} className="relative flex min-w-0 flex-1 justify-center overflow-hidden px-6 py-8 md:px-10 md:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute -top-16 right-0 size-72 rounded-full bg-[#93c5fd]/70 blur-3xl" />
          <span className="absolute bottom-0 left-1/4 size-80 rounded-full bg-[#bfdbfe] blur-3xl" />
        </div>
        <div className={`relative w-full ${ancho}`}>
          <p className="text-xs font-semibold tracking-[0.14em] text-[#1e3a8a]">UNIVERSIDAD DEL VALLE</p>
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  )
}
