import type { ReactNode } from 'react'

type ConNombreProps = {
  nombre: string
  children: ReactNode
  arriba?: boolean
  mostrar?: boolean
}

// El nombre visible sale al pasar el mouse o al llegar con Tab.
// El lector de pantalla usa el nombre del botón, no este letrero.
export function ConNombre({ nombre, children, arriba = true, mostrar = true }: ConNombreProps) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 rounded-md bg-[#202124] px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-md transition duration-150 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none ${arriba ? 'bottom-[calc(100%+8px)] translate-y-1' : 'top-[calc(100%+8px)] -translate-y-1'} ${mostrar ? '' : 'hidden'}`}
      >
        {nombre}
      </span>
    </span>
  )
}
