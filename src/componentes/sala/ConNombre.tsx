import { useEffect, useRef, useState, type ReactNode } from 'react'

type ConNombreProps = {
  nombre: string
  children: ReactNode
  arriba?: boolean
  mostrar?: boolean
  // «fin» pega el letrero al borde derecho del botón: el último botón de la barra lo usa
  // para que el letrero no se salga de la pantalla en el celular (revisión final, S6-C04).
  alinear?: 'centro' | 'fin'
}

// El nombre visible sale al pasar el mouse o al llegar con Tab.
// El lector de pantalla usa el nombre del botón, no este letrero.
// Esc lo esconde sin mover el foco ni el mouse (WCAG 1.4.13); vuelve al salir y entrar otra vez.
export function ConNombre({ nombre, children, arriba = true, mostrar = true, alinear = 'centro' }: ConNombreProps) {
  const [cerrado, setCerrado] = useState(false)
  const raiz = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const nodo = raiz.current
    if (!nodo) return
    function alPulsar(evento: KeyboardEvent) {
      if (evento.key === 'Escape' && nodo && (nodo.contains(document.activeElement) || nodo.matches(':hover'))) {
        setCerrado(true)
      }
    }
    function abrir() {
      setCerrado(false)
    }
    document.addEventListener('keydown', alPulsar)
    nodo.addEventListener('focusout', abrir)
    nodo.addEventListener('mouseleave', abrir)
    return () => {
      document.removeEventListener('keydown', alPulsar)
      nodo.removeEventListener('focusout', abrir)
      nodo.removeEventListener('mouseleave', abrir)
    }
  }, [])

  return (
    <span ref={raiz} className="group relative inline-flex">
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-30 ${alinear === 'fin' ? 'right-0' : 'left-1/2 -translate-x-1/2'} rounded-md bg-[#202124] px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-md transition duration-150 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:transition-none ${arriba ? 'bottom-[calc(100%+8px)] translate-y-1' : 'top-[calc(100%+8px)] -translate-y-1'} ${mostrar && !cerrado ? '' : 'hidden'}`}
      >
        {nombre}
      </span>
    </span>
  )
}
