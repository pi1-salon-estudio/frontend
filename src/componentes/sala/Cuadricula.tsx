import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as Tecla, type ReactNode } from 'react'
import { Aviso } from '../Aviso.tsx'
import { ConNombre } from './ConNombre.tsx'
import { AVATARES } from '../avatares.ts'
import { btnSecundario } from '../../estilos.ts'
import type { Participante } from '../../tiempo-real/contrato.ts'
import type { FaseVideo, MediosDePersona } from '../../sala/use-video.ts'

export type PanelLateral = 'chat' | 'personas' | 'audio' | null

const VISTAS = [
  { id: 'solo', nombre: 'Solo la pantalla', detalle: 'La pantalla compartida ocupa toda la sala.' },
  { id: 'lado', nombre: 'Pantalla y cámaras al lado', detalle: 'La pantalla grande y las cámaras en una columna.' },
  { id: 'abajo', nombre: 'Pantalla y cámaras abajo', detalle: 'La pantalla grande y las cámaras en una fila.' },
  { id: 'mosaico', nombre: 'Mosaico', detalle: 'Todos del mismo tamaño.' },
] as const

type Vista = (typeof VISTAS)[number]['id']
type Modo = 'rejilla' | Vista

const movimiento =
  'transition duration-200 ease-out hover:brightness-110 active:scale-95 motion-reduce:transition-none motion-reduce:hover:brightness-100 motion-reduce:active:scale-100'

type CuadriculaProps = {
  participantes: Participante[]
  uid: string
  local: MediaStream | null
  remotos: Map<string, MediaStream>
  medios: Map<string, MediosDePersona>
  fase: FaseVideo
  fallo: boolean
  panel: PanelLateral
  salidaId: string
  revision: number
  estadoPropio: MediosDePersona
  puedeCompartir: boolean
  avisoPantalla: string
  onReintentar: () => void
  onAlternarCamara: () => void
  onAlternarMicrofono: () => void
  onCompartir: () => void
  onPanel: (panel: PanelLateral) => void
  onSalir: () => void
}

function columnas(cantidad: number): string {
  if (cantidad <= 1) return 'grid-cols-1'
  if (cantidad <= 4) return 'grid-cols-1 sm:grid-cols-2'
  return 'grid-cols-2 sm:grid-cols-3'
}

function claseAvatar(id: string): string {
  return AVATARES.find((avatar) => avatar.id === id)?.clase ?? AVATARES[0].clase
}

function mediosDe(persona: Participante, stream: MediaStream | null, medios: Map<string, MediosDePersona>): MediosDePersona {
  const aviso = medios.get(persona.uid)
  if (aviso) return aviso
  return { camara: enVivo(stream, 'video'), microfono: enVivo(stream, 'audio'), presentando: false }
}

function enVivo(stream: MediaStream | null, tipo: 'audio' | 'video'): boolean {
  return Boolean(stream?.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live' && pista.enabled && !pista.muted))
}

function anuncioDeMedios(
  antes: Map<string, MediosDePersona>,
  ahora: Map<string, MediosDePersona>,
  participantes: Participante[],
  uid: string,
): string {
  const partes: string[] = []
  for (const persona of participantes) {
    if (persona.uid === uid) continue
    const estado = ahora.get(persona.uid)
    const previo = antes.get(persona.uid)
    if (!estado) continue
    if (!previo) {
      if (estado.presentando) partes.push(`${persona.nombreUsuario} está presentando.`)
      continue
    }
    if (previo.presentando !== estado.presentando) {
      partes.push(estado.presentando ? `${persona.nombreUsuario} empezó a presentar.` : `${persona.nombreUsuario} dejó de presentar.`)
    }
    if (previo.microfono !== estado.microfono) {
      partes.push(estado.microfono ? `${persona.nombreUsuario} encendió el micrófono.` : `${persona.nombreUsuario} apagó el micrófono.`)
    }
    if (previo.camara !== estado.camara) {
      partes.push(estado.camara ? `${persona.nombreUsuario} encendió la cámara.` : `${persona.nombreUsuario} apagó la cámara.`)
    }
  }
  return partes.join(' ')
}

function tienePista(stream: MediaStream | null, tipo: 'audio' | 'video'): boolean {
  return Boolean(stream?.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live'))
}

function etiqueta(nombre: string, propio: boolean, mediosPersona: MediosDePersona): string {
  const microfono = mediosPersona.microfono ? 'micrófono encendido' : 'micrófono apagado'
  const camara = mediosPersona.camara ? 'cámara encendida' : 'cámara apagada'
  const presenta = mediosPersona.presentando ? (propio ? ' Estás presentando.' : ' Está presentando.') : ''
  return propio ? `Tu video, ${microfono}, ${camara}.${presenta}` : `Video de ${nombre}, ${microfono}, ${camara}.${presenta}`
}

export function Cuadricula({
  participantes,
  uid,
  local,
  remotos,
  medios,
  fase,
  fallo,
  panel,
  salidaId,
  revision,
  estadoPropio,
  puedeCompartir,
  avisoPantalla,
  onReintentar,
  onAlternarCamara,
  onAlternarMicrofono,
  onCompartir,
  onPanel,
  onSalir,
}: CuadriculaProps) {
  const [volumen, setVolumen] = useState(0.8)
  const [silenciados, setSilenciados] = useState<Set<string>>(new Set())
  const cantidad = participantes.length
  const solo = cantidad <= 1

  function alternarSilencio(id: string) {
    setSilenciados((actual) => {
      const siguiente = new Set(actual)
      if (siguiente.has(id)) siguiente.delete(id)
      else siguiente.add(id)
      return siguiente
    })
  }

  const hayAudio = fase === 'listo' && tienePista(local, 'audio')
  const hayVideo = fase === 'listo' && tienePista(local, 'video')
  const hayPresentacion = participantes.some((persona) =>
    persona.uid === uid ? estadoPropio.presentando : medios.get(persona.uid)?.presentando,
  )
  const [vista, setVista] = useState<Vista>('lado')
  const [menuVista, setMenuVista] = useState(false)
  const [anuncioVista, setAnuncioVista] = useState('')
  const cajaVista = useRef<HTMLDivElement>(null)
  const botonVista = useRef<HTMLButtonElement>(null)
  const vistaActual = VISTAS.find((item) => item.id === vista) ?? VISTAS[1]
  if (!hayPresentacion && menuVista) setMenuVista(false)
  const [fotoMedios, setFotoMedios] = useState(medios)
  const [anuncioRemoto, setAnuncioRemoto] = useState('')
  const [presentandoVisto, setPresentandoVisto] = useState(estadoPropio.presentando)
  const [anuncioPropio, setAnuncioPropio] = useState('')
  if (fotoMedios !== medios) {
    const texto = anuncioDeMedios(fotoMedios, medios, participantes, uid)
    setFotoMedios(medios)
    if (texto) setAnuncioRemoto(texto)
  }
  if (presentandoVisto !== estadoPropio.presentando) {
    setPresentandoVisto(estadoPropio.presentando)
    setAnuncioPropio(estadoPropio.presentando ? 'Empezaste a presentar.' : 'Dejaste de presentar.')
  }

  function alternarPanel(destino: 'chat' | 'personas' | 'audio') {
    onPanel(panel === destino ? null : destino)
  }

  function aplicarVista(siguiente: Vista, cerrarMenu: boolean) {
    if (siguiente !== vista) {
      const nombre = VISTAS.find((item) => item.id === siguiente)?.nombre ?? 'elegida'
      setVista(siguiente)
      setAnuncioVista(`Vista cambiada a ${nombre}.`)
    }
    if (cerrarMenu) {
      setMenuVista(false)
      botonVista.current?.focus()
    }
  }

  useEffect(() => {
    if (!menuVista) return
    function fuera(evento: globalThis.PointerEvent) {
      const objetivo = evento.target
      if (!(objetivo instanceof Node) || cajaVista.current?.contains(objetivo)) return
      setMenuVista(false)
    }
    function tecla(evento: KeyboardEvent) {
      if (evento.key !== 'Escape') return
      evento.preventDefault()
      setMenuVista(false)
      botonVista.current?.focus()
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [menuVista])

  return (
    <section aria-labelledby="titulo-video" className="flex min-h-0 flex-1 flex-col">
      <h2 id="titulo-video" className="sr-only">
        Videos de la sala
      </h2>
      <div aria-live="polite" className="shrink-0">
        {fase === 'pidiendo' && <p className="px-1 text-sm text-white">Preparando la cámara y el micrófono.</p>}
        {fase === 'denegado' && (
          <Aviso tipo="error" titulo="El navegador bloqueó la cámara y el micrófono">
            En el candado de la barra de dirección, permite la cámara y el micrófono y pulsa Volver a intentar. Puedes seguir usando el chat.
          </Aviso>
        )}
        {fase === 'sin-dispositivo' && (
          <Aviso tipo="error" titulo="No encontramos una cámara o un micrófono">
            Puedes seguir usando el chat.
          </Aviso>
        )}
        {(fase === 'error' || fallo) && (
          <Aviso tipo="error" titulo="No pudimos conectar el video">
            Revisa tu conexión y vuelve a intentarlo. El chat sigue disponible.
          </Aviso>
        )}
        {fase === 'listo' && solo && (
          <p className="px-1 text-sm text-white/80">Todavía no hay nadie más en la sala. Cuando entre alguien, lo verás aquí.</p>
        )}
      </div>
      {(fase === 'denegado' || fase === 'error' || fallo) && (
        <button type="button" onClick={onReintentar} className={`${btnSecundario} mt-3 self-start`}>
          Volver a intentar
        </button>
      )}
      <p aria-live="polite" className="sr-only">
        {anuncioRemoto} {anuncioPropio}
      </p>
      <p aria-live="polite" className="sr-only">
        {anuncioVista}
      </p>
      <ZonaVideos
        participantes={participantes}
        uid={uid}
        local={local}
        remotos={remotos}
        medios={medios}
        estadoPropio={estadoPropio}
        salidaId={salidaId}
        revision={revision}
        silenciados={silenciados}
        volumen={volumen}
        solo={solo}
        vista={vista}
        onSilencio={alternarSilencio}
      />
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 py-3">
        {cantidad > 1 && (
          <label className="flex items-center gap-2 text-xs text-white" htmlFor="volumen-demas">
            Volumen de los demás
            <input
              id="volumen-demas"
              type="range"
              min={0}
              max={100}
              value={Math.round(volumen * 100)}
              aria-valuetext={`${Math.round(volumen * 100)} por ciento`}
              onChange={(evento) => setVolumen(Number(evento.target.value) / 100)}
              className="w-24 accent-[#8ab4f8]"
            />
          </label>
        )}
        <BotonCircular
          etiqueta={
            hayAudio
              ? estadoPropio.microfono
                ? 'Micrófono encendido'
                : 'Micrófono apagado'
              : fase === 'pidiendo'
                ? 'Preparando micrófono'
                : 'Activar micrófono'
          }
          presionado={hayAudio ? estadoPropio.microfono : false}
          peligro={!hayAudio || !estadoPropio.microfono}
          deshabilitado={!hayAudio && fase === 'pidiendo'}
          onClick={hayAudio ? onAlternarMicrofono : onReintentar}
        >
          {hayAudio && estadoPropio.microfono ? <IconoAudio /> : <IconoAudioOff />}
        </BotonCircular>
        {hayVideo && (
          <BotonCircular
            etiqueta={estadoPropio.camara ? 'Cámara encendida' : 'Cámara apagada'}
            presionado={estadoPropio.camara}
            peligro={!estadoPropio.camara}
            onClick={onAlternarCamara}
          >
            {estadoPropio.camara ? <IconoVideo /> : <IconoVideoOff />}
          </BotonCircular>
        )}
        <BotonCircular
          etiqueta={
            puedeCompartir
              ? estadoPropio.presentando
                ? 'Estás presentando. Dejar de presentar'
                : 'Compartir pantalla'
              : 'Compartir pantalla no está disponible en este navegador'
          }
          presionado={puedeCompartir ? estadoPropio.presentando : undefined}
          activo={estadoPropio.presentando}
          noDisponible={!puedeCompartir}
          onClick={onCompartir}
        >
          <IconoPantalla />
        </BotonCircular>
        {hayPresentacion && (
          <div ref={cajaVista} className="sala-entrar relative inline-flex">
            <ConNombre nombre="Modo de vista" mostrar={!menuVista}>
              <button
                ref={botonVista}
                type="button"
                onClick={() => setMenuVista((abierto) => !abierto)}
                aria-label={`Modo de vista. ${vistaActual.nombre}`}
                aria-expanded={menuVista}
                aria-controls={menuVista ? 'menu-vista' : undefined}
                aria-haspopup="true"
                className={`inline-flex size-12 items-center justify-center rounded-full ${movimiento} ${menuVista ? 'bg-white text-[#202124]' : 'bg-[#3c4043] text-white'}`}
              >
                <IconoVista />
              </button>
            </ConNombre>
            {menuVista && <MenuVista vista={vista} onElegir={(siguiente) => aplicarVista(siguiente, true)} onMover={(siguiente) => aplicarVista(siguiente, false)} />}
          </div>
        )}
        {!puedeCompartir && !avisoPantalla && (
          <p className="w-full text-center text-sm text-white">
            Este navegador no deja compartir la pantalla. Ábrelo en un computador.
          </p>
        )}
        {avisoPantalla && (
          <p key={avisoPantalla} role="status" className="sala-entrar w-full text-center text-sm text-white">
            {avisoPantalla}
          </p>
        )}
        <BotonCircular etiqueta="Salir de la sala" peligro onClick={onSalir}>
          <IconoSalir />
        </BotonCircular>
        <BotonCircular
          etiqueta={panel === 'chat' ? 'Cerrar el chat' : 'Abrir el chat'}
          presionado={panel === 'chat'}
          activo={panel === 'chat'}
          onClick={() => alternarPanel('chat')}
        >
          <IconoChat />
        </BotonCircular>
        <BotonCircular
          etiqueta={panel === 'personas' ? 'Cerrar la lista de personas' : `Ver las personas (${cantidad})`}
          alinear="fin"
          presionado={panel === 'personas'}
          activo={panel === 'personas'}
          onClick={() => alternarPanel('personas')}
        >
          <IconoPersonas />
        </BotonCircular>
        <BotonCircular
          etiqueta={panel === 'audio' ? 'Cerrar la configuración de audio' : 'Configuración de audio'}
          alinear="fin"
          presionado={panel === 'audio'}
          activo={panel === 'audio'}
          onClick={() => alternarPanel('audio')}
        >
          <IconoAjustes />
        </BotonCircular>
      </div>
    </section>
  )
}

function ZonaVideos({
  participantes,
  uid,
  local,
  remotos,
  medios,
  estadoPropio,
  salidaId,
  revision,
  silenciados,
  volumen,
  solo,
  vista,
  onSilencio,
}: {
  participantes: Participante[]
  uid: string
  local: MediaStream | null
  remotos: Map<string, MediaStream>
  medios: Map<string, MediosDePersona>
  estadoPropio: MediosDePersona
  salidaId: string
  revision: number
  silenciados: Set<string>
  volumen: number
  solo: boolean
  vista: Vista
  onSilencio: (id: string) => void
}) {
  const zona = useRef<HTMLDivElement>(null)
  const presentadores = participantes.filter((persona) => (persona.uid === uid ? estadoPropio.presentando : medios.get(persona.uid)?.presentando))
  const resto = participantes.filter((persona) => !presentadores.some((otro) => otro.uid === persona.uid))
  const modo = modoDe(presentadores.length > 0, vista, resto.length)
  const firma = `${modo}:${presentadores.map((persona) => persona.uid).join(',')}`
  const indicePresentador = new Map(presentadores.map((persona, indice) => [persona.uid, indice]))
  const indiceCamara = new Map(resto.map((persona, indice) => [persona.uid, indice]))

  useLayoutEffect(() => {
    const nodo = zona.current
    if (!nodo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animacion = nodo.animate(
      [
        { opacity: 0.4, transform: 'scale(0.985)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 240, easing: 'ease-out' },
    )
    return () => animacion.cancel()
  }, [firma])

  function baldosa(persona: Participante) {
    const esPropio = persona.uid === uid
    const stream = esPropio ? local : (remotos.get(persona.uid) ?? null)
    const estado = esPropio ? estadoPropio : mediosDe(persona, stream, medios)
    const muestra = Boolean(stream && (estado.presentando || estado.camara))
    const silenciado = silenciados.has(persona.uid)
    const volumenPersona = esPropio || silenciado ? 0 : volumen
    const esPresentador = indicePresentador.has(persona.uid)
    const oculto = modo === 'solo' && !esPresentador
    const puesto = lugar(modo, esPresentador, indicePresentador.get(persona.uid) ?? 0, presentadores.length, indiceCamara.get(persona.uid) ?? 0)
    return (
      <article
        key={persona.uid}
        aria-label={etiqueta(persona.nombreUsuario, esPropio, estado)}
        aria-hidden={oculto ? true : undefined}
        inert={oculto ? true : undefined}
        style={puesto.style}
        className={`${oculto ? '' : 'sala-entrar'} overflow-hidden rounded-2xl text-white ${estado.presentando ? 'bg-black' : 'bg-[#3c4043]'} ${puesto.className}`}
      >
        {muestra && stream ? (
          <Video
            stream={stream}
            muted={esPropio}
            volumen={volumenPersona}
            salidaId={esPropio ? '' : salidaId}
            marca={esPropio ? revision : 0}
            className={
              oculto
                ? 'sr-only'
                : `absolute inset-0 size-full ${estado.presentando ? 'bg-black object-contain' : 'object-cover'} ${esPropio && !estado.presentando ? '-scale-x-100' : ''}`
            }
          />
        ) : (
          <span aria-hidden="true" className={`absolute top-1/2 left-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full ${claseAvatar(persona.avatar)}`} />
        )}
        {stream && !muestra && (
          <Video stream={stream} muted={esPropio} volumen={volumenPersona} salidaId={esPropio ? '' : salidaId} marca={0} className="sr-only" />
        )}
        {estado.presentando && (
          <p className="sala-entrar absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-md bg-[#1d4ed8] px-2.5 py-1 text-sm font-semibold">
            {esPropio ? 'Estás presentando' : `${persona.nombreUsuario} está presentando`}
          </p>
        )}
        {!esPropio && !oculto && (
          <span className="absolute top-3 right-3 z-10">
            <ConNombre nombre={silenciado ? `Activar el audio de ${persona.nombreUsuario}` : `Silenciar a ${persona.nombreUsuario}`} arriba={false}>
              <button
                type="button"
                onClick={() => onSilencio(persona.uid)}
                aria-pressed={silenciado}
                aria-label={silenciado ? `Activar el audio de ${persona.nombreUsuario}` : `Silenciar a ${persona.nombreUsuario}`}
                className={`inline-flex size-11 items-center justify-center rounded-full ${movimiento} ${silenciado ? 'bg-[#c5221f] text-white' : 'bg-black/55 text-white'}`}
              >
                {silenciado ? <IconoAudio /> : <IconoAudioOff />}
              </button>
            </ConNombre>
          </span>
        )}
        <p className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-md bg-black/60 px-2.5 py-1 text-sm">
          {!estado.microfono && <IconoAudioOff />}
          {!estado.camara && <IconoVideoOff />}
          <span className="truncate">{esPropio ? 'Tú' : persona.nombreUsuario}</span>
        </p>
      </article>
    )
  }

  // Las baldosas no cambian de padre: si el video se desmonta, la imagen se corta.
  return (
    <div className="relative mt-3 min-h-0 flex-1 overflow-hidden" style={{ containerType: 'size' }}>
      <div ref={zona} className={`absolute inset-0 ${claseZona(modo, participantes.length, presentadores.length, solo)}`}>
        {participantes.map((persona) => baldosa(persona))}
      </div>
    </div>
  )
}

function modoDe(hay: boolean, vista: Vista, camaras: number): Modo {
  if (!hay) return 'rejilla'
  if ((vista === 'lado' || vista === 'abajo') && camaras === 0) return 'solo'
  return vista
}

function claseZona(modo: Modo, personas: number, presentadores: number, sola: boolean): string {
  if (modo === 'lado') return 'overflow-x-hidden overflow-y-auto'
  if (modo === 'abajo') return 'overflow-x-auto overflow-y-hidden'
  const celdas = modo === 'solo' ? Math.max(presentadores, 1) : Math.max(personas, 1)
  const centrada = modo === 'rejilla' && sola ? ' mx-auto max-w-5xl' : ''
  return `grid auto-rows-fr gap-3 ${columnas(celdas)}${centrada}`
}

function lugar(
  modo: Modo,
  esPresentador: boolean,
  indicePresentador: number,
  totalPresentadores: number,
  indiceCamara: number,
): { className: string; style?: CSSProperties } {
  if (modo === 'rejilla' || modo === 'mosaico' || (modo === 'solo' && esPresentador)) {
    return { className: 'relative h-full min-h-[140px] min-w-0' }
  }
  if (modo === 'solo') return { className: 'pointer-events-none absolute top-0 left-0 size-px overflow-hidden opacity-0' }
  const n = Math.max(totalPresentadores, 1)
  if (modo === 'lado') {
    if (esPresentador) {
      const separacion = n > 1 ? 0.75 : 0
      return {
        className: 'sticky left-0 z-10 w-[calc(100%-8.25rem)] sm:w-[calc(100%-11.75rem)] md:w-[calc(100%-13.75rem)]',
        style: {
          top: `calc(${indicePresentador} * ((100% - ${(n - 1) * separacion}rem) / ${n} + ${separacion}rem))`,
          height: `calc((100% - ${(n - 1) * separacion}rem) / ${n})`,
          marginBottom: indicePresentador < n - 1 ? `${separacion}rem` : 0,
        },
      }
    }
    return {
      className: 'absolute right-0 h-32 w-[7.5rem] sm:w-44 md:w-52',
      style: { top: `calc(${indiceCamara} * (8rem + 0.75rem))` },
    }
  }
  if (esPresentador) {
    const separacion = n > 1 ? 0.75 : 0
    return {
        className: 'sticky left-0 z-10',
        style: {
          top: 0,
          width: '100cqw',
          height: `calc((100% - 10.25rem - ${(n - 1) * separacion}rem) / ${n})`,
          marginBottom: indicePresentador < n - 1 ? `${separacion}rem` : 0,
        },
    }
  }
  return {
    className: 'absolute bottom-2 h-36 w-48',
    style: { left: `calc(${indiceCamara} * (12rem + 0.75rem))` },
  }
}

function BotonCircular({
  etiqueta,
  presionado,
  peligro = false,
  activo = false,
  deshabilitado = false,
  noDisponible = false,
  alinear,
  onClick,
  children,
}: {
  etiqueta: string
  presionado?: boolean
  peligro?: boolean
  activo?: boolean
  deshabilitado?: boolean
  // Se ve deshabilitado pero sigue con foco: así el teclado y el lector de pantalla
  // llegan a él y oyen por qué no se puede usar (heurística H1 del sprint 5).
  noDisponible?: boolean
  alinear?: 'centro' | 'fin'
  onClick: () => void
  children: ReactNode
}) {
  const tono = peligro ? 'bg-[#c5221f] text-white' : activo ? 'bg-white text-[#202124]' : 'bg-[#3c4043] text-white'
  return (
    <ConNombre nombre={etiqueta} alinear={alinear}>
      <button
        type="button"
        disabled={deshabilitado}
        aria-disabled={noDisponible || undefined}
        onClick={noDisponible ? undefined : onClick}
        aria-label={etiqueta}
        aria-pressed={presionado}
        className={`inline-flex size-12 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${movimiento} ${tono}`}
      >
        <span key={etiqueta} className="sala-icono inline-flex">
          {children}
        </span>
      </button>
    </ConNombre>
  )
}

function MenuVista({ vista, onElegir, onMover }: { vista: Vista; onElegir: (vista: Vista) => void; onMover: (vista: Vista) => void }) {
  const raiz = useRef<HTMLDivElement>(null)
  const moverFoco = useRef(true)

  useEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    raiz.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [vista])

  function alTecla(evento: Tecla<HTMLButtonElement>) {
    const orden = VISTAS.map((item) => item.id)
    const actual = orden.indexOf(vista)
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowRight') {
      evento.preventDefault()
      moverFoco.current = true
      onMover(orden[(actual + 1) % orden.length])
    } else if (evento.key === 'ArrowUp' || evento.key === 'ArrowLeft') {
      evento.preventDefault()
      moverFoco.current = true
      onMover(orden[(actual - 1 + orden.length) % orden.length])
    }
  }

  return (
    <div className="absolute bottom-[calc(100%+12px)] left-1/2 z-40 w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2">
      <div ref={raiz} id="menu-vista" className="sala-menu rounded-2xl border border-white/10 bg-[#2d2e30] p-2 text-white shadow-xl">
        <p id="titulo-vista" className="px-3 py-2 text-xs font-semibold text-white/70">
          Modo de vista
        </p>
        <div role="radiogroup" aria-labelledby="titulo-vista" className="flex flex-col gap-1">
          {VISTAS.map((item) => {
            const elegido = item.id === vista
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                tabIndex={elegido ? 0 : -1}
                aria-checked={elegido}
                onKeyDown={alTecla}
                onClick={() => onElegir(item.id)}
                className={`rounded-xl px-3 py-2 text-left ${elegido ? 'bg-white text-[#202124]' : 'text-white hover:bg-white/10'}`}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  {elegido && <IconoMarca />}
                  {item.nombre}
                </span>
                <span className={`mt-0.5 block text-xs ${elegido ? 'text-[#3c4043]' : 'text-white/70'}`}>{item.detalle}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function IconoVista() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </svg>
  )
}

function IconoMarca() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconoAudio() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4" strokeLinecap="round" />
    </svg>
  )
}

function IconoAudioOff() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 4l16 16" strokeLinecap="round" />
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 9.5 4.8" strokeLinecap="round" />
    </svg>
  )
}

function IconoVideo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="M15 10.5l6-3v9l-6-3z" strokeLinejoin="round" />
    </svg>
  )
}

function IconoVideoOff() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 4l18 16" strokeLinecap="round" />
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="M15 10.5l6-3v9l-6-3z" strokeLinejoin="round" />
    </svg>
  )
}

function IconoSalir() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.2 14.4c-1.6-1-3.1-2.3-4.2-3.8L9.7 9c.3-.3.4-.7.2-1.1A12 12 0 0 1 9.3 4.5c0-.6-.4-1-1-1H5c-.6 0-1 .4-1 1C4 13.4 10.6 20 19.5 20c.6 0 1-.4 1-1v-3.3c0-.6-.4-1-1-1-.9 0-1.8-.1-2.6-.4-.4-.1-.8 0-1.1.3l-1.6 1.6-2 .2z" />
    </svg>
  )
}

function IconoChat() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M5 6h14v9H9l-4 3V6z" strokeLinejoin="round" />
    </svg>
  )
}

function IconoAjustes() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" strokeLinecap="round" />
    </svg>
  )
}

function IconoPantalla() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" strokeLinecap="round" />
    </svg>
  )
}

function IconoPersonas() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="9" cy="9" r="3" />
      <path d="M4 19c1-3 2.8-4.5 5-4.5S13 16 14 19" strokeLinecap="round" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M16 14.6c2 .3 3.4 1.6 4.2 4.4" strokeLinecap="round" />
    </svg>
  )
}

function Video({
  stream,
  muted,
  volumen,
  salidaId,
  marca,
  className,
}: {
  stream: MediaStream
  muted: boolean
  volumen: number
  salidaId: string
  marca: number
  className: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.srcObject = stream
  }, [stream, marca])
  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.volume = volumen
  }, [volumen])
  useEffect(() => {
    const video = ref.current as (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }) | null
    if (!video || !salidaId || typeof video.setSinkId !== 'function') return
    void video.setSinkId(salidaId).catch(() => undefined)
  }, [salidaId, stream])
  return (
    <video ref={ref} autoPlay playsInline muted={muted} className={className}>
      <track kind="captions" srcLang="es" label="Video en vivo, sin subtítulos" />
    </video>
  )
}
