export type OpcionDispositivo = {
  id: string
  etiqueta: string
}

type ConfiguracionAudioProps = {
  microfonos: OpcionDispositivo[]
  salidas: OpcionDispositivo[]
  microfonoId: string
  salidaId: string
  puedeElegirSalida: boolean
  ocupado: boolean
  error: string
  onMicrofono: (id: string) => void
  onSalida: (id: string) => void
}

export function ConfiguracionAudio({
  microfonos,
  salidas,
  microfonoId,
  salidaId,
  puedeElegirSalida,
  ocupado,
  error,
  onMicrofono,
  onSalida,
}: ConfiguracionAudioProps) {
  return (
    <form className="flex flex-col gap-5 px-4 py-4" aria-busy={ocupado}>
      <p className="text-sm text-[#5f6368]">Elige qué micrófono usas y por dónde se escucha a las demás personas.</p>
      <div>
        <label htmlFor="microfono-sala" className="text-sm font-semibold">
          Micrófono
        </label>
        <select
          id="microfono-sala"
          value={microfonoId}
          disabled={ocupado || microfonos.length === 0}
          onChange={(evento) => onMicrofono(evento.target.value)}
          className="mt-1.5 h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-[15px]"
        >
          {microfonos.length === 0 && <option value="">No hay micrófonos disponibles</option>}
          {microfonos.map((opcion) => (
            <option key={opcion.id || 'predeterminado'} value={opcion.id}>
              {opcion.etiqueta}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="salida-sala" className="text-sm font-semibold">
          Salida de audio
        </label>
        {puedeElegirSalida ? (
          <select
            id="salida-sala"
            value={salidaId}
            disabled={ocupado || salidas.length === 0}
            onChange={(evento) => onSalida(evento.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-[15px]"
          >
            {salidas.length === 0 && <option value="">No hay salidas disponibles</option>}
            {salidas.map((opcion) => (
              <option key={opcion.id || 'predeterminada'} value={opcion.id}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
        ) : (
          <p id="salida-sala" className="mt-1.5 text-sm text-[#5f6368]">
            Este navegador usa la salida de audio del sistema.
          </p>
        )}
      </div>
      {error && <p className="text-sm text-aviso">{error}</p>}
      {ocupado && <p className="sr-only">Cambiando el dispositivo de audio.</p>}
    </form>
  )
}
