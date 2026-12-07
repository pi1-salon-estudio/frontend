import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import {
  EVENTOS,
  deLaSala,
  leerCandidatoRemoto,
  leerDescripcionRemota,
  leerMediosRemotos,
  leerSalio,
  type CandidatoRtc,
  type DescripcionRtc,
  type Participante,
  type ServidorIce,
} from '../tiempo-real/contrato.ts'

export type FaseVideo = 'pidiendo' | 'listo' | 'denegado' | 'sin-dispositivo' | 'error'

export type MediosDePersona = { camara: boolean; microfono: boolean }

export type OpcionDispositivo = { id: string; etiqueta: string }

const STUN_PUBLICO: ServidorIce[] = [{ urls: 'stun:stun.l.google.com:19302' }]
const ESPERA_PARA_OFRECER_MS = 2000
const REINICIOS_MAXIMOS = 2

type Par = {
  pc: RTCPeerConnection
  ignorarOferta: boolean
  ofreciendo: boolean
  respondiendo: boolean
  candidatos: RTCIceCandidateInit[]
}

type Opciones = {
  socket: RefObject<Socket | null>
  salaId: string
  uid: string
  participantes: Participante[]
  conectada: boolean
  ice: ServidorIce[]
}

// US-12. El audio y el video van de navegador a navegador.
// Si los dos tienen cámara o micrófono, ofrece el uid menor. Si solo uno tiene medios, ofrece ese.
// Si el otro no avisa en dos segundos, ofrece quien sí tiene medios: pudo haber negado el permiso.
// Una oferta que llega mientras el permiso sigue abierto se guarda. Responder antes deja el SDP en recvonly
// y, cuando la cámara aparece, ya no se renegocia: esa persona nunca envía su video.
// Si la conexión falla o las pistas llegan cuando el par ya negoció, se cierra ese par y se ofrece de nuevo.
// La otra persona, si no puede aplicar esa oferta sobre el par viejo, lo descarta y responde con uno nuevo.
export function useVideo({ socket, salaId, uid, participantes, conectada, ice }: Opciones) {
  const [fase, setFase] = useState<FaseVideo>('pidiendo')
  const [local, setLocal] = useState<MediaStream | null>(null)
  const [remotos, setRemotos] = useState<Map<string, MediaStream>>(new Map())
  const [medios, setMedios] = useState<Map<string, MediosDePersona>>(new Map())
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const [espera, setEspera] = useState(false)
  const [revision, setRevision] = useState(0)
  const [rehacer, setRehacer] = useState(0)
  const [microfonoId, setMicrofonoId] = useState('')
  const [salidaId, setSalidaId] = useState('')
  const [microfonos, setMicrofonos] = useState<OpcionDispositivo[]>([])
  const [salidas, setSalidas] = useState<OpcionDispositivo[]>([])
  const [errorAudio, setErrorAudio] = useState('')
  const [cambiandoAudio, setCambiandoAudio] = useState(false)
  const microfonoRef = useRef('')
  const pares = useRef(new Map<string, Par>())
  const localRef = useRef<MediaStream | null>(null)
  const faseRef = useRef<FaseVideo>('pidiendo')
  const ofertasPendientes = useRef(new Map<string, DescripcionRtc>())
  const candidatosPendientes = useRef(new Map<string, CandidatoRtc[]>())
  const forzarOferta = useRef(new Set<string>())
  const reinicios = useRef(new Map<string, number>())
  const reiniciando = useRef(new Set<string>())
  const iceRef = useRef<ServidorIce[]>(STUN_PUBLICO)
  const mediosRef = useRef(medios)
  const puedePedir = typeof navigator.mediaDevices?.getUserMedia === 'function'

  const cambiarFase = useCallback((siguiente: FaseVideo) => {
    faseRef.current = siguiente
    setFase(siguiente)
  }, [])

  function cerrarPar(otro: string) {
    const par = pares.current.get(otro)
    if (!par) return
    par.pc.close()
    pares.current.delete(otro)
    ofertasPendientes.current.delete(otro)
    candidatosPendientes.current.delete(otro)
    setRemotos((actual) => {
      if (!actual.has(otro)) return actual
      const siguiente = new Map(actual)
      siguiente.delete(otro)
      return siguiente
    })
  }

  function asegurarPar(otro: string): Par {
    const ya = pares.current.get(otro)
    if (ya) return ya
    const pc = new RTCPeerConnection({ iceServers: iceRef.current })
    const par: Par = { pc, ignorarOferta: false, ofreciendo: false, respondiendo: false, candidatos: [] }
    pc.onicecandidate = (evento) => {
      if (!evento.candidate) return
      socket.current?.emit(EVENTOS.candidato, { salaId, para: otro, candidato: evento.candidate.toJSON() })
    }
    pc.ontrack = (evento) => {
      const flujo = evento.streams[0] ?? new MediaStream([evento.track])
      setRemotos((actual) => new Map(actual).set(otro, flujo))
    }
    pc.onconnectionstatechange = () => {
      if (pares.current.get(otro)?.pc !== pc) return
      if (pc.connectionState === 'connected') {
        reinicios.current.delete(otro)
        forzarOferta.current.delete(otro)
        const otroFallo = [...pares.current.values()].some((item) => item.pc.connectionState === 'failed')
        if (!otroFallo) setFallo(false)
        return
      }
      if (pc.connectionState === 'failed') reiniciar(otro)
    }
    const stream = localRef.current
    if (stream) {
      for (const pista of stream.getTracks()) pc.addTrack(pista, stream)
    }
    pares.current.set(otro, par)
    return par
  }

  function reiniciar(otro: string) {
    if (reiniciando.current.has(otro)) return
    const veces = reinicios.current.get(otro) ?? 0
    if (veces >= REINICIOS_MAXIMOS) {
      setFallo(true)
      return
    }
    reiniciando.current.add(otro)
    reinicios.current.set(otro, veces + 1)
    forzarOferta.current.add(otro)
    queueMicrotask(() => {
      reiniciando.current.delete(otro)
      cerrarPar(otro)
      setFallo(false)
      setRehacer((valor) => valor + 1)
    })
  }

  function engancharPistas(par: Par, otro: string): boolean {
    const stream = localRef.current
    if (!stream) return true
    const faltan = stream.getTracks().filter((pista) => pista.readyState === 'live' && !par.pc.getSenders().some((emisor) => emisor.track === pista))
    if (faltan.length === 0) return true
    if (par.pc.remoteDescription || par.pc.localDescription) {
      reiniciar(otro)
      return false
    }
    for (const pista of faltan) par.pc.addTrack(pista, stream)
    return true
  }

  async function ofrecer(otro: string, par: Par) {
    if (par.respondiendo || par.ofreciendo || par.pc.signalingState !== 'stable' || par.pc.remoteDescription) return
    par.ofreciendo = true
    try {
      await par.pc.setLocalDescription()
      socket.current?.emit(EVENTOS.oferta, { salaId, para: otro, descripcion: par.pc.localDescription })
    } catch (error) {
      par.ofreciendo = false
      if (error instanceof DOMException && error.name === 'InvalidStateError') return
      setFallo(true)
    }
  }

  async function recibirDescripcion(de: string, descripcion: DescripcionRtc, reintento = false) {
    const par = asegurarPar(de)
    if (!engancharPistas(par, de)) return
    const educado = uid > de
    const choque = descripcion.type === 'offer' && (par.ofreciendo || par.pc.signalingState !== 'stable')
    par.ignorarOferta = !educado && choque
    if (par.ignorarOferta) return
    const guardados = candidatosPendientes.current.get(de)
    if (guardados) {
      par.candidatos.push(...guardados)
      candidatosPendientes.current.delete(de)
    }
    if (descripcion.type === 'offer') par.respondiendo = true
    try {
      if (choque && par.pc.signalingState !== 'stable') await par.pc.setLocalDescription({ type: 'rollback' })
      await par.pc.setRemoteDescription(descripcion)
      for (const candidato of par.candidatos) await par.pc.addIceCandidate(candidato)
      par.candidatos = []
      if (descripcion.type !== 'offer') return
      await par.pc.setLocalDescription()
      socket.current?.emit(EVENTOS.respuesta, { salaId, para: de, descripcion: par.pc.localDescription })
    } catch (error) {
      par.respondiendo = false
      if (!reintento) {
        cerrarPar(de)
        await recibirDescripcion(de, descripcion, true)
        return
      }
      throw error
    }
  }

  async function recibirCandidato(de: string, candidato: CandidatoRtc) {
    if (faseRef.current === 'pidiendo' && puedePedir) {
      const lista = candidatosPendientes.current.get(de) ?? []
      lista.push(candidato)
      candidatosPendientes.current.set(de, lista)
      return
    }
    const par = pares.current.get(de) ?? asegurarPar(de)
    if (!par.pc.remoteDescription) {
      par.candidatos.push(candidato)
      return
    }
    if (par.ignorarOferta) return
    await par.pc.addIceCandidate(candidato)
  }

  const acciones = useRef({ recibirDescripcion, recibirCandidato, cerrarPar })

  useEffect(() => {
    iceRef.current = ice.length > 0 ? ice : STUN_PUBLICO
    mediosRef.current = medios
    acciones.current = { recibirDescripcion, recibirCandidato, cerrarPar }
  })

  useEffect(() => {
    const actual = socket.current
    if (!actual || !conectada) return
    if (!puedePedir) {
      actual.emit(EVENTOS.medios, { salaId, camara: false, microfono: false })
      return
    }
    let vigente = true
    const pedir = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    const audio = microfonoRef.current ? { deviceId: { exact: microfonoRef.current } } : true
    pedir({ audio, video: true })
      .then((stream) => {
        if (!vigente) {
          stream.getTracks().forEach((pista) => pista.stop())
          return
        }
        localRef.current = stream
        setLocal(stream)
        const idMicrofono = stream.getAudioTracks()[0]?.getSettings().deviceId ?? ''
        if (idMicrofono) {
          microfonoRef.current = idMicrofono
          setMicrofonoId(idMicrofono)
        }
        cambiarFase('listo')
        setFallo(false)
        actual.emit(EVENTOS.medios, { salaId, camara: pistaEnVivo(stream, 'video'), microfono: pistaEnVivo(stream, 'audio') })
      })
      .catch((error: unknown) => {
        if (!vigente) return
        const nombre = error instanceof DOMException ? error.name : ''
        const sinEquipo = nombre === 'NotFoundError' || nombre === 'NotReadableError'
        const bloqueado = nombre === 'NotAllowedError' || nombre === 'SecurityError'
        cambiarFase(sinEquipo ? 'sin-dispositivo' : bloqueado ? 'denegado' : 'error')
        actual.emit(EVENTOS.medios, { salaId, camara: false, microfono: false })
      })
    return () => {
      vigente = false
      localRef.current?.getTracks().forEach((pista) => pista.stop())
      localRef.current = null
      setLocal(null)
    }
  }, [socket, conectada, salaId, intento, puedePedir, cambiarFase])

  useEffect(() => {
    if (!conectada) return
    const reloj = setTimeout(() => setEspera(true), ESPERA_PARA_OFRECER_MS)
    return () => clearTimeout(reloj)
  }, [conectada, salaId])

  const presentesIds = participantes
    .map((persona) => persona.uid)
    .filter((id) => id !== uid)
    .sort()
    .join(',')

  useEffect(() => {
    const stream = localRef.current
    const actual = socket.current
    if (!stream || !actual || fase !== 'listo') return
    actual.emit(EVENTOS.medios, {
      salaId,
      camara: pistaEnVivo(stream, 'video'),
      microfono: pistaEnVivo(stream, 'audio'),
    })
  }, [presentesIds, fase, salaId, socket])

  useEffect(() => {
    const actual = socket.current
    if (!actual) return
    function alSalir(datos: unknown) {
      const salio = leerSalio(datos)
      if (!salio || salio.salaId !== salaId || salio.uid === uid) return
      acciones.current.cerrarPar(salio.uid)
    }
    function alMedios(datos: unknown) {
      const leidos = leerMediosRemotos(datos)
      if (!leidos || leidos.salaId !== salaId || leidos.uid === uid) return
      setMedios((actual) => new Map(actual).set(leidos.uid, { camara: leidos.camara, microfono: leidos.microfono }))
    }
    function aLaDescripcion(datos: unknown) {
      if (!deLaSala(datos, salaId)) return
      const descripcion = leerDescripcionRemota(datos)
      if (!descripcion || descripcion.de === uid) return
      if (descripcion.descripcion.type === 'offer' && faseRef.current === 'pidiendo' && puedePedir) {
        ofertasPendientes.current.set(descripcion.de, descripcion.descripcion)
        return
      }
      void acciones.current.recibirDescripcion(descripcion.de, descripcion.descripcion).catch(() => setFallo(true))
    }
    function alCandidato(datos: unknown) {
      if (!deLaSala(datos, salaId)) return
      const candidato = leerCandidatoRemoto(datos)
      if (!candidato || candidato.de === uid) return
      void acciones.current.recibirCandidato(candidato.de, candidato.candidato).catch(() => setFallo(true))
    }
    actual.on(EVENTOS.salio, alSalir)
    actual.on(EVENTOS.medios, alMedios)
    actual.on(EVENTOS.oferta, aLaDescripcion)
    actual.on(EVENTOS.respuesta, aLaDescripcion)
    actual.on(EVENTOS.candidato, alCandidato)
    return () => {
      actual.off(EVENTOS.salio, alSalir)
      actual.off(EVENTOS.medios, alMedios)
      actual.off(EVENTOS.oferta, aLaDescripcion)
      actual.off(EVENTOS.respuesta, aLaDescripcion)
      actual.off(EVENTOS.candidato, alCandidato)
    }
  }, [socket, salaId, uid, puedePedir])

  useEffect(() => {
    const presentes = new Set(participantes.map((persona) => persona.uid).filter((id) => id !== uid))
    for (const otro of pares.current.keys()) {
      if (!presentes.has(otro)) cerrarPar(otro)
    }
    const permisoResuelto = fase !== 'pidiendo' || !puedePedir
    if (permisoResuelto) {
      const pendientes = [...ofertasPendientes.current.entries()]
      ofertasPendientes.current.clear()
      for (const [de, descripcion] of pendientes) {
        if (!presentes.has(de)) continue
        void recibirDescripcion(de, descripcion).catch(() => setFallo(true))
      }
    }
    if (!socket.current) return
    const stream = localRef.current
    const yoTengo = Boolean(stream && stream.getTracks().length > 0)
    for (const otro of presentes) {
      const par = asegurarPar(otro)
      if (!engancharPistas(par, otro)) continue
      const ajenos = mediosRef.current.get(otro)
      const sinMediosAjenos = Boolean(ajenos && !ajenos.camara && !ajenos.microfono)
      const ofrecerAhora = permisoResuelto && yoTengo && (forzarOferta.current.has(otro) || uid < otro || sinMediosAjenos || espera)
      if (ofrecerAhora) void ofrecer(otro, par)
    }
    // Las funciones leen los refs de esta renderización. No deben rehacer la malla por sí solas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [participantes, local, socket, uid, medios, espera, fase, puedePedir, rehacer])

  useEffect(() => {
    const actuales = pares.current
    const ofertas = ofertasPendientes.current
    const candidatos = candidatosPendientes.current
    return () => {
      for (const par of actuales.values()) par.pc.close()
      actuales.clear()
      ofertas.clear()
      candidatos.clear()
    }
  }, [salaId])

  function alternarPista(tipo: 'audio' | 'video') {
    const stream = localRef.current
    if (!stream) return
    const pistas = stream.getTracks().filter((pista) => pista.kind === tipo && pista.readyState === 'live')
    if (pistas.length === 0) return
    const encendido = pistas.some((pista) => pista.enabled)
    for (const pista of pistas) pista.enabled = !encendido
    setRevision((valor) => valor + 1)
    socket.current?.emit(EVENTOS.medios, {
      salaId,
      camara: pistaEnVivo(stream, 'video'),
      microfono: pistaEnVivo(stream, 'audio'),
    })
  }

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    let vigente = true
    async function leer() {
      try {
        const lista = await navigator.mediaDevices.enumerateDevices()
        if (!vigente) return
        setMicrofonos(opcionesDe(lista, 'audioinput', 'Micrófono'))
        setSalidas(opcionesDe(lista, 'audiooutput', 'Salida'))
      } catch {
        if (!vigente) return
        setMicrofonos([])
        setSalidas([])
      }
    }
    void leer()
    navigator.mediaDevices.addEventListener('devicechange', leer)
    return () => {
      vigente = false
      navigator.mediaDevices.removeEventListener('devicechange', leer)
    }
  }, [local])

  async function elegirMicrofono(deviceId: string) {
    const anterior = localRef.current
    if (!anterior || cambiandoAudio || deviceId === microfonoRef.current) return
    setCambiandoAudio(true)
    setErrorAudio('')
    let pedido: MediaStream | null = null
    try {
      pedido = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        video: false,
      })
      const nueva = pedido.getAudioTracks()[0]
      if (!nueva) throw new Error('sin-microfono')
      const encendido = anterior.getAudioTracks().some((pista) => pista.readyState === 'live' && pista.enabled)
      nueva.enabled = encendido
      for (const par of pares.current.values()) {
        const emisor = par.pc.getSenders().find((item) => item.track?.kind === 'audio')
        if (emisor) await emisor.replaceTrack(nueva)
      }
      for (const pista of anterior.getAudioTracks()) {
        anterior.removeTrack(pista)
        pista.stop()
      }
      anterior.addTrack(nueva)
      const id = nueva.getSettings().deviceId || deviceId
      microfonoRef.current = id
      setMicrofonoId(id)
      setRevision((valor) => valor + 1)
      socket.current?.emit(EVENTOS.medios, {
        salaId,
        camara: pistaEnVivo(anterior, 'video'),
        microfono: pistaEnVivo(anterior, 'audio'),
      })
    } catch {
      pedido?.getTracks().forEach((pista) => pista.stop())
      setErrorAudio('No pudimos usar ese micrófono.')
    } finally {
      setCambiandoAudio(false)
    }
  }

  async function elegirSalida(deviceId: string) {
    const prueba = document.createElement('audio') as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
    if (typeof prueba.setSinkId !== 'function') {
      setErrorAudio('Este navegador usa la salida de audio del sistema.')
      return
    }
    setCambiandoAudio(true)
    setErrorAudio('')
    try {
      await prueba.setSinkId(deviceId)
      setSalidaId(deviceId)
    } catch {
      setErrorAudio('No pudimos usar esa salida de audio.')
    } finally {
      setCambiandoAudio(false)
    }
  }

  function reintentar() {
    for (const persona of participantes) {
      if (persona.uid !== uid) forzarOferta.current.add(persona.uid)
    }
    reinicios.current.clear()
    for (const par of pares.current.values()) par.pc.close()
    pares.current.clear()
    ofertasPendientes.current.clear()
    candidatosPendientes.current.clear()
    setRemotos(new Map())
    setMedios(new Map())
    setFallo(false)
    setEspera(false)
    cambiarFase('pidiendo')
    setIntento((valor) => valor + 1)
  }

  const faseVisible = conectada && !puedePedir ? 'sin-dispositivo' : fase
  return {
    fase: faseVisible,
    local,
    remotos,
    medios,
    fallo,
    reintentar,
    alternarCamara: () => alternarPista('video'),
    alternarMicrofono: () => alternarPista('audio'),
    revision,
    microfonos,
    salidas,
    microfonoId,
    salidaId,
    puedeElegirSalida: typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
    errorAudio,
    cambiandoAudio,
    elegirMicrofono,
    elegirSalida,
  }
}

function opcionesDe(lista: MediaDeviceInfo[], tipo: MediaDeviceKind, nombre: string): OpcionDispositivo[] {
  let numero = 0
  return lista
    .filter((dispositivo) => dispositivo.kind === tipo)
    .map((dispositivo) => {
      numero += 1
      return { id: dispositivo.deviceId, etiqueta: dispositivo.label || `${nombre} ${numero}` }
    })
}

function pistaEnVivo(stream: MediaStream, tipo: 'audio' | 'video'): boolean {
  return stream.getTracks().some((pista) => pista.kind === tipo && pista.readyState === 'live' && pista.enabled)
}
