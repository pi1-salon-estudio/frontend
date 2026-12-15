import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ResultadoEnvio } from '../../sala/use-sala-en-vivo.ts'
import { LARGO_MAXIMO_MENSAJE } from '../../tiempo-real/contrato.ts'

type EscribirMensajeProps = {
  deshabilitado: boolean
  enviar: (texto: string) => Promise<ResultadoEnvio>
}

const AVISO_LARGO = LARGO_MAXIMO_MENSAJE - 50

// Decisión 7: campo de una línea dentro de un formulario, así Enter envía de forma nativa.
export function EscribirMensaje({ deshabilitado, enviar }: EscribirMensajeProps) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [foco, setFoco] = useState(0)
  // Lo que hay en el campo en este momento, para leerlo cuando termina un envío.
  const textoRef = useRef('')
  const enviandoRef = useRef(false)
  // Enter mientras otro mensaje se envía: se manda apenas termine el anterior.
  // Mensajes enviados con Enter mientras otro viajaba. Cada uno se guarda al pulsar Enter,
  // así lo que se escribe después no se pega al anterior.
  const cola = useRef<string[]>([])

  function cambiarTexto(valor: string) {
    textoRef.current = valor
    setTexto(valor)
  }

  useEffect(() => {
    if (foco === 0) return
    document.getElementById('mensaje')?.focus()
  }, [foco])

  async function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const limpio = textoRef.current.trim()
    // US-10 «Mensaje vacío»: no se envía nada.
    if (!limpio || deshabilitado) return
    if (enviandoRef.current) {
      cola.current.push(limpio)
      cambiarTexto('')
      return
    }
    enviandoRef.current = true
    setEnviando(true)
    let siguiente: string | null = limpio
    // El campo se vacía al enviar, no al recibir la respuesta: así lo que se escribe
    // mientras viaja el mensaje no se borra (hallazgo D6 del sprint 6).
    while (siguiente) {
      const actual: string = siguiente
      cambiarTexto('')
      setError('')
      const resultado = await enviar(actual)
      if (!resultado.ok) {
        const sinEnviar = [actual, ...cola.current]
        cola.current = []
        if (!textoRef.current.trim() && sinEnviar.length === 1) {
          // Nada nuevo en el campo: vuelve el mensaje que no salió, para reenviarlo.
          cambiarTexto(actual)
          setError(resultado.mensaje)
        } else {
          setError(`${resultado.mensaje} No se envió: ${sinEnviar.map((m) => `«${m}»`).join(', ')}.`)
        }
        break
      }
      siguiente = cola.current.shift() ?? null
    }
    enviandoRef.current = false
    setEnviando(false)
    setFoco((n) => n + 1)
  }

  const errorId = error ? 'mensaje-error' : undefined

  return (
    <form noValidate onSubmit={(evento) => void alEnviar(evento)} className="border-t border-[#e5e5e5] px-3 py-3">
      <label htmlFor="mensaje" className="sr-only">
        Escribe un mensaje
      </label>
      <div className="flex items-center gap-2">
        <input
          id="mensaje"
          name="mensaje"
          type="text"
          value={texto}
          disabled={deshabilitado}
          autoComplete="off"
          maxLength={LARGO_MAXIMO_MENSAJE}
          placeholder="Enviar un mensaje"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(evento) => {
            cambiarTexto(evento.target.value)
            setError('')
          }}
          className={`h-11 min-w-0 flex-1 rounded-full bg-[#f1f3f4] px-4 text-[15px] text-[#202124] placeholder:text-[#5f6368] disabled:opacity-60 ${error ? 'border-2 border-aviso' : 'border border-transparent'}`}
        />
        <button
          type="submit"
          // No se deshabilita mientras envía: con el botón deshabilitado, el navegador
          // ignora Enter en el campo y el mensaje siguiente no entra a la cola.
          disabled={deshabilitado}
          aria-busy={enviando || undefined}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-pino px-4 text-sm font-semibold text-white transition duration-200 ease-out hover:bg-pino-hover active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          {enviando ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 px-2 text-xs leading-4 text-aviso">
          {error}
        </p>
      )}
      {texto.length >= AVISO_LARGO && (
        <p className="mt-1.5 px-2 text-xs leading-4 text-[#5f6368]">
          {texto.length} de {LARGO_MAXIMO_MENSAJE} caracteres.
        </p>
      )}
    </form>
  )
}
