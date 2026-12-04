import { useEffect, useRef, useState } from 'react'
import { Aviso } from '../Aviso.tsx'
import { AVATARES } from '../avatares.ts'
import { btnSecundario } from '../../estilos.ts'
import type { Participante } from '../../tiempo-real/contrato.ts'
import type { FaseVideo, MediosDePersona } from '../../sala/use-video.ts'

type CuadriculaProps = {
  participantes: Participante[]
  uid: string
  local: MediaStream | null
  remotos: Map<string, MediaStream>
  medios: Map<string, MediosDePersona>
  fase: FaseVideo
  fallo: boolean
  onReintentar: () => void
  onAlternarCamara: () => void
  onAlternarMicrofono: () => void
}

function columnas(cantidad: number): string {
  if (cantidad <= 1) return 'grid-cols-1'
  if (cantidad <= 4) return 'grid-cols-1 sm:grid-cols-2'
  return 'grid-cols-2 sm:grid-cols-3'
}

function claseAvatar(id: string): string {
  return AVATARES.find((avatar) => avatar.id === id)?.clase ?? AVATARES[0].clase
}

function mediosDe(
  persona: Participante,
  localUid: string,
  fase: FaseVideo,
  stream: MediaStream | null,
  medios: Map<string, MediosDePersona>,
): MediosDePersona {
  if (persona.uid === localUid) {
    return fase === 'listo' ? { camara: pistaEncendida(stream, 'video'), microfono: pistaEncendida(stream, 'audio') } : { camara: false, microfono: false }
  }
  const aviso = medios.get(persona.uid)
  if (aviso) return aviso
  return { camara: enVivo(stream, 'video'), microfono: enVivo(stream, 'audio') }
}

function enVivo(stream: MediaStream | null, tipo: 'audio' | 'video'): boolean {
  return Boolean(stream?.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live' && pista.enabled && !pista.muted))
}

function pistaEncendida(stream: MediaStream | null, tipo: 'audio' | 'video'): boolean {
  return Boolean(stream?.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live' && pista.enabled))
}

function tienePista(stream: MediaStream | null, tipo: 'audio' | 'video'): boolean {
  return Boolean(stream?.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live'))
}

function etiqueta(nombre: string, propio: boolean, mediosPersona: MediosDePersona): string {
  const microfono = mediosPersona.microfono ? 'micrófono encendido' : 'micrófono apagado'
  const camara = mediosPersona.camara ? 'cámara encendida' : 'cámara apagada'
  return propio ? `Tu video, ${microfono}, ${camara}` : `Video de ${nombre}, ${microfono}, ${camara}`
}

export function Cuadricula({
  participantes,
  uid,
  local,
  remotos,
  medios,
  fase,
  fallo,
  onReintentar,
  onAlternarCamara,
  onAlternarMicrofono,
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

  return (
    <section aria-labelledby="titulo-video" className="mt-6">
      <h2 id="titulo-video" className="sr-only">
        Videos de la sala
      </h2>
      <div aria-live="polite">
        {fase === 'pidiendo' && <p className="text-base text-piedra">Preparando la cámara y el micrófono.</p>}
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
          <p className="text-base text-piedra">Todavía no hay nadie más en la sala. Cuando entre alguien, lo verás aquí.</p>
        )}
      </div>
      {(fase === 'denegado' || fase === 'error' || fallo) && (
        <button type="button" onClick={onReintentar} className={`${btnSecundario} mt-4`}>
          Volver a intentar
        </button>
      )}
      {cantidad > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm" htmlFor="volumen-demas">
            Volumen de los demás
            <input
              id="volumen-demas"
              type="range"
              min={0}
              max={100}
              value={Math.round(volumen * 100)}
              aria-valuetext={`${Math.round(volumen * 100)} por ciento`}
              onChange={(evento) => setVolumen(Number(evento.target.value) / 100)}
            />
          </label>
        </div>
      )}
      <div className={`mt-4 grid gap-3 ${columnas(Math.max(cantidad, 1))}`}>
        {participantes.map((persona) => {
          const propio = persona.uid === uid
          const stream = propio ? local : (remotos.get(persona.uid) ?? null)
          const estado = mediosDe(persona, uid, fase, stream, medios)
          const silenciado = silenciados.has(persona.uid)
          const volumenPersona = propio || silenciado ? 0 : volumen
          return (
            <div key={persona.uid} className="min-w-0">
              <article aria-label={etiqueta(persona.nombreUsuario, propio, estado)} className="relative aspect-video overflow-hidden rounded-xl bg-tinta text-white">
                {stream && estado.camara ? (
                  <Video stream={stream} muted={propio} volumen={volumenPersona} className="h-full w-full object-cover" />
                ) : (
                  <span aria-hidden="true" className={`absolute top-1/2 left-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full ${claseAvatar(persona.avatar)}`} />
                )}
                {stream && !estado.camara && <Video stream={stream} muted={propio} volumen={volumenPersona} className="sr-only" />}
                {!propio && (
                  <button
                    type="button"
                    onClick={() => alternarSilencio(persona.uid)}
                    aria-pressed={silenciado}
                    aria-label={silenciado ? `Activar el audio de ${persona.nombreUsuario}` : `Silenciar a ${persona.nombreUsuario}`}
                    className={`absolute top-3 right-3 z-10 inline-flex min-h-11 items-center rounded-lg px-3 text-[13px] font-semibold ${silenciado ? 'bg-tinta text-white' : 'border border-linea bg-papel text-tinta'}`}
                  >
                    {silenciado ? 'Activar audio' : 'Silenciar'}
                  </button>
                )}
                <p className="absolute bottom-3 left-3 flex flex-wrap gap-2 text-[13px] leading-[18px]">
                  <span className="rounded-full bg-tinta/80 px-2.5 py-1">{propio ? 'Tú' : persona.nombreUsuario}</span>
                  <span className="rounded-full bg-tinta/80 px-2.5 py-1">{estado.microfono ? 'Micrófono encendido' : 'Micrófono apagado'}</span>
                  <span className="rounded-full bg-tinta/80 px-2.5 py-1">{estado.camara ? 'Cámara encendida' : 'Cámara apagada'}</span>
                </p>
              </article>
              {propio && fase === 'listo' && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {tienePista(local, 'audio') && (
                    <button type="button" onClick={onAlternarMicrofono} aria-pressed={estado.microfono} className={btnSecundario}>
                      {estado.microfono ? 'Apagar micrófono' : 'Prender micrófono'}
                    </button>
                  )}
                  {tienePista(local, 'video') && (
                    <button type="button" onClick={onAlternarCamara} aria-pressed={estado.camara} className={btnSecundario}>
                      {estado.camara ? 'Apagar cámara' : 'Prender cámara'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Video({ stream, muted, volumen, className }: { stream: MediaStream; muted: boolean; volumen: number; className: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (video.srcObject !== stream) video.srcObject = stream
    video.volume = volumen
  }, [stream, volumen])
  return (
    <video ref={ref} autoPlay playsInline muted={muted} className={className}>
      <track kind="captions" srcLang="es" label="Video en vivo, sin subtítulos" />
    </video>
  )
}
