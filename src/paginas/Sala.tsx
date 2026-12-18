import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorApi } from '../api/usuarios.ts'
import { obtenerSala, type Sala } from '../api/salas.ts'
import { Aviso } from '../componentes/Aviso.tsx'
import { CopiarId } from '../componentes/CopiarId.tsx'
import { EditarSala } from '../componentes/sala/EditarSala.tsx'
import { EliminarSala } from '../componentes/sala/EliminarSala.tsx'
import { EscribirMensaje } from '../componentes/sala/EscribirMensaje.tsx'
import { ListaMensajes } from '../componentes/sala/ListaMensajes.tsx'
import { Participantes } from '../componentes/sala/Participantes.tsx'
import { ConfiguracionAudio } from '../componentes/sala/ConfiguracionAudio.tsx'
import { ConNombre } from '../componentes/sala/ConNombre.tsx'
import { Cuadricula, type PanelLateral } from '../componentes/sala/Cuadricula.tsx'
import { btnPeligro, btnPrimario, btnSecundario, tituloPagina, transicionBoton } from '../estilos.ts'
import { tokenActual } from '../firebase/ingresar.ts'
import { useHistorial } from '../sala/use-historial.ts'
import { useSalaEnVivo, type EstadoConexion } from '../sala/use-sala-en-vivo.ts'
import { useVideo } from '../sala/use-video.ts'
import { useSesion } from '../sesion/use-sesion.ts'
import { useTitulo } from '../use-titulo.ts'

export function Sala() {
  const { id = '' } = useParams()
  const { estado } = useSesion()
  const uid = estado.tipo === 'lista' ? (estado.perfil?.uid ?? '') : ''
  const [sala, setSala] = useState<Sala | null>(null)
  const [mensaje, setMensaje] = useState('')
  const fase = mensaje ? 'error' : sala?.id === id ? 'lista' : 'cargando'
  useTitulo(fase === 'lista' && sala ? sala.nombre : 'Sala')

  useEffect(() => {
    let vigente = true
    void (async () => {
      try {
        const token = await tokenActual()
        const encontrada = await obtenerSala(token, id)
        if (!vigente) return
        setMensaje('')
        setSala(encontrada)
      } catch (error) {
        if (!vigente) return
        setSala(null)
        setMensaje(error instanceof ErrorApi ? error.message : 'No pudimos abrir la sala. Inténtalo de nuevo.')
      }
    })()
    return () => {
      vigente = false
    }
  }, [id])

  if (fase === 'lista' && sala && uid) return <SalaAbierta key={sala.id} sala={sala} uid={uid} onCambio={setSala} />

  // Solo estos estados van en región viva. El chat no: ver decisión 8.
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#202124] px-6">
      <div aria-live="polite" aria-busy={fase === 'cargando'} className="w-full max-w-md rounded-3xl bg-white p-8 text-[#0f172a]">
        <h1 className={tituloPagina}>Sala</h1>
        {fase === 'error' ? (
          <>
            <p className="mt-3 text-aviso">{mensaje}</p>
            <p className="mt-4">
              <Link to="/panel" className={`${btnPrimario} mt-4`}>
                Volver al panel
              </Link>
            </p>
          </>
        ) : (
          <p className="mt-3">Abriendo la sala.</p>
        )}
      </div>
    </div>
  )
}

type SalaAbiertaProps = {
  sala: Sala
  uid: string
  onCambio: (sala: Sala) => void
}

function SalaAbierta({ sala, uid, onCambio }: SalaAbiertaProps) {
  const navigate = useNavigate()
  const [dialogo, setDialogo] = useState<'editar' | 'eliminar' | null>(null)
  const [estadoNombre, setEstadoNombre] = useState('')
  const [panel, setPanel] = useState<PanelLateral>('chat')
  const [panelVisto, setPanelVisto] = useState<'chat' | 'personas' | 'audio'>(panel ?? 'chat')
  if (panel && panel !== panelVisto) setPanelVisto(panel)

  // US-07 «Eliminación con participantes conectados»: el invitado vuelve al panel con un aviso.
  // El anfitrión no: él ya va al panel desde el diálogo de eliminar.
  const onEliminada = useCallback(() => {
    if (sala.esAnfitrion) return
    navigate('/panel', { replace: true, state: { salaCerrada: sala.nombre } })
  }, [sala, navigate])

  const vivo = useSalaEnVivo({ salaId: sala.id, uid, onEliminada })
  const video = useVideo({
    socket: vivo.socketRef,
    salaId: sala.id,
    uid,
    participantes: vivo.participantes,
    conectada: vivo.conexion === 'conectada',
    ice: vivo.ice,
    mediosIniciales: vivo.mediosIniciales,
  })
  const historial = useHistorial({
    salaId: sala.id,
    agregar: vivo.agregar,
    reconexiones: vivo.reconexiones,
    masAntiguo: vivo.mensajes[0]?.id ?? null,
  })

  if (vivo.conexion === 'no-existe') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#202124] px-6">
        <div aria-live="polite" className="w-full max-w-md rounded-3xl bg-white p-8 text-[#0f172a]">
          <h1 className={tituloPagina}>Sala</h1>
          <p className="mt-3 text-aviso">Esta sala ya no existe. Puede que la hayan eliminado.</p>
          <p className="mt-4">
            <Link to="/panel" className={btnPrimario}>
              Volver al panel
            </Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-[#202124] text-white">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3">
        {/* Con base de 10rem, en el celular los botones del anfitrión bajan de línea y el nombre no se corta a una letra (S6-C06). */}
        <h1 className="min-w-0 grow basis-40 truncate text-lg font-semibold">{sala.nombre}</h1>
        <p className="text-sm text-white/80">{sala.esAnfitrion ? 'Anfitrión' : 'En la sala'}</p>
        {sala.esAnfitrion && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialogo('editar')} className={`rounded-full bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20 ${transicionBoton}`}>
              Editar nombre
            </button>
            <button type="button" onClick={() => setDialogo('eliminar')} className={btnPeligro}>
              Eliminar sala
            </button>
          </div>
        )}
      </header>
      <div className="px-4 pt-2">
        <CopiarId valor={sala.id} enLinea compacto />
        <div aria-live="polite">{estadoNombre && <p className="sala-entrar mt-1 text-sm font-semibold text-emerald-300">{estadoNombre}</p>}</div>
      </div>
      <div aria-live="polite" className="px-3">
        <AvisoConexion conexion={vivo.conexion} reintentar={vivo.reintentar} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-2 md:flex-row">
        <Cuadricula
          participantes={vivo.participantes}
          uid={uid}
          local={video.local}
          remotos={video.remotos}
          medios={video.medios}
          fase={video.fase}
          fallo={video.fallo}
          panel={panel}
          salidaId={video.salidaId}
          revision={video.revision}
          estadoPropio={{ camara: video.camaraEncendida, microfono: video.microfonoEncendido, presentando: video.presentando }}
          puedeCompartir={video.puedeCompartir}
          avisoPantalla={video.avisoPantalla}
          onReintentar={video.reintentar}
          onAlternarCamara={video.alternarCamara}
          onAlternarMicrofono={video.alternarMicrofono}
          onCompartir={video.compartirPantalla}
          onPanel={setPanel}
          onSalir={() => navigate('/panel')}
        />
        <div
          className={`grid min-h-0 min-w-0 overflow-hidden transition-all duration-300 ease-out motion-reduce:transition-none ${
            panel
              ? 'flex-1 translate-y-0 grid-rows-[1fr] opacity-100 md:w-[380px] md:flex-none md:translate-x-0'
              : 'h-0 flex-none translate-y-2 grid-rows-[0fr] opacity-0 md:h-full md:w-0 md:translate-x-3'
          }`}
          inert={panel ? undefined : true}
          aria-hidden={panel ? undefined : true}
        >
          <aside className={`flex min-h-0 flex-col overflow-hidden rounded-2xl bg-white text-[#202124] ${panel ? 'shadow-xl' : 'shadow-none'}`}>
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e5e5] px-4">
              <h2 id={idPanel(panelVisto)} className="text-lg font-semibold">
                <span key={panelVisto} className="sala-entrar inline-block">
                  {textoPanel(panelVisto, vivo.participantes.length)}
                </span>
              </h2>
              <ConNombre nombre="Cerrar panel">
                <button
                  type="button"
                  onClick={() => setPanel(null)}
                  className={`inline-flex size-11 items-center justify-center rounded-full text-2xl leading-none hover:bg-black/5 ${transicionBoton}`}
                  aria-label="Cerrar panel"
                >
                  ×
                </button>
              </ConNombre>
            </div>
            <div className="relative min-h-0 flex-1">
              <section
                aria-labelledby={panelVisto === 'chat' ? 'titulo-chat' : undefined}
                aria-hidden={panelVisto !== 'chat'}
                inert={panelVisto !== 'chat' ? true : undefined}
                className={claseCapa(panelVisto === 'chat', 'flex flex-col')}
              >
                <div className="min-h-0 flex-1">
                  <ListaMensajes
                    mensajes={vivo.mensajes}
                    uid={uid}
                    estado={historial.fase}
                    onReintentar={historial.reintentar}
                    hayMas={historial.hayMas}
                    cargandoAnteriores={historial.cargandoAnteriores}
                    errorAnteriores={historial.errorAnteriores}
                    onCargarAnteriores={() => void historial.cargarAnteriores()}
                  />
                </div>
                <EscribirMensaje deshabilitado={vivo.conexion !== 'conectada'} enviar={vivo.enviar} />
              </section>
              <section
                aria-labelledby={panelVisto === 'personas' ? 'titulo-participantes' : undefined}
                aria-hidden={panelVisto !== 'personas'}
                inert={panelVisto !== 'personas' ? true : undefined}
                className={claseCapa(panelVisto === 'personas', 'flex flex-col')}
              >
                <Participantes participantes={vivo.participantes} uid={uid} enPanel />
              </section>
              <section
                aria-labelledby={panelVisto === 'audio' ? 'titulo-audio' : undefined}
                aria-hidden={panelVisto !== 'audio'}
                inert={panelVisto !== 'audio' ? true : undefined}
                className={claseCapa(panelVisto === 'audio', 'overflow-y-auto')}
              >
                <ConfiguracionAudio
                  microfonos={video.microfonos}
                  salidas={video.salidas}
                  microfonoId={video.microfonoId}
                  salidaId={video.salidaId}
                  puedeElegirSalida={video.puedeElegirSalida}
                  ocupado={video.cambiandoAudio}
                  error={video.errorAudio}
                  onMicrofono={(id) => void video.elegirMicrofono(id)}
                  onSalida={(id) => void video.elegirSalida(id)}
                />
              </section>
            </div>
          </aside>
        </div>
      </div>
      {/* Decisión 8: anuncios de mensajes de otros y de entradas y salidas, sin mover el foco. */}
      <p aria-live="polite" className="sr-only">
        {vivo.anuncio}
      </p>
      {sala.esAnfitrion && (
        <>
          <EditarSala
            key={`editar-${sala.nombre}`}
            sala={sala}
            abierto={dialogo === 'editar'}
            onCerrar={() => setDialogo(null)}
            onGuardada={(nueva) => {
              onCambio(nueva)
              setEstadoNombre('Nombre guardado.')
              setDialogo(null)
            }}
          />
          <EliminarSala
            sala={sala}
            abierto={dialogo === 'eliminar'}
            onCerrar={() => setDialogo(null)}
            eliminarEnVivo={vivo.eliminarEnVivo}
          />
        </>
      )}
    </div>
  )
}

function claseCapa(activa: boolean, extra: string): string {
  return `absolute inset-0 min-h-0 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
    activa ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
  } ${extra}`
}

function idPanel(panel: 'chat' | 'personas' | 'audio'): string {
  if (panel === 'chat') return 'titulo-chat'
  if (panel === 'personas') return 'titulo-participantes'
  return 'titulo-audio'
}

function textoPanel(panel: 'chat' | 'personas' | 'audio', total: number): string {
  if (panel === 'chat') return 'Chat'
  if (panel === 'personas') return `Personas (${total})`
  return 'Configuración'
}

function AvisoConexion({ conexion, reintentar }: { conexion: EstadoConexion; reintentar: () => void }) {
  if (conexion === 'conectada' || conexion === 'no-existe') return null
  if (conexion === 'conectando') return <Aviso tipo="informacion" titulo="Conectando con la sala…" />
  if (conexion === 'reconectando') {
    return (
      <Aviso tipo="informacion" titulo="Se perdió la conexión. Reconectando…">
        Puedes seguir leyendo. Los mensajes nuevos llegan cuando vuelva la conexión.
      </Aviso>
    )
  }
  const rechazada = conexion === 'rechazada'
  return (
    <>
      <Aviso tipo="error" titulo={rechazada ? 'No pudimos validar tu sesión en la sala.' : 'Sin conexión con la sala.'}>
        {rechazada
          ? 'Vuelve a intentarlo. Si sigue igual, cierra sesión e ingresa de nuevo.'
          : 'Revisa tu internet y vuelve a intentarlo.'}
      </Aviso>
      <button type="button" onClick={reintentar} className={`${btnSecundario} mt-3`}>
        Reintentar
      </button>
    </>
  )
}
