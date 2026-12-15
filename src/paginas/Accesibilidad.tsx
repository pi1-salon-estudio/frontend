import { Link } from 'react-router-dom'
import { textoSecundario, tituloPagina } from '../estilos.ts'
import { useTitulo } from '../use-titulo.ts'

// US-15. El estado y la fecha se cambian aquí cuando termine la revisión WCAG 2.2
// del sprint 6. No se escribe una cifra que no se haya medido.
const ESTADO = 'En revisión. Estamos comparando cada pantalla con los criterios A y AA de WCAG 2.2.'
const ULTIMA_REVISION = 'diciembre de 2026'
const URL_REPORTE = 'https://github.com/pi1-salon-estudio/frontend/issues/new/choose'

const PUEDES = [
  'Recorrer todo con el teclado: Tab avanza, Mayús+Tab retrocede, Entrar o Espacio activan.',
  'Ir directo al contenido con el enlace «Saltar al contenido», el primero de cada página.',
  'Saber el estado de la sala con un lector de pantalla: los botones dicen «Micrófono apagado», «Cámara apagada» o «Estás presentando».',
  'Escribir en el chat de la sala cuando no puedes o no quieres hablar.',
  'Usar el fondo oscuro en la pantalla de ingreso.',
] as const

const FALTA = [
  'Las conversaciones de voz de la sala no tienen subtítulos en directo. El chat queda como alternativa escrita.',
  'Compartir pantalla depende del navegador: en muchos celulares no está disponible y el botón lo explica.',
] as const

export function Accesibilidad() {
  useTitulo('Declaración de accesibilidad')

  return (
    <article className="max-w-2xl">
      <h1 className={tituloPagina}>Declaración de accesibilidad</h1>
      <p className={textoSecundario}>
        El Salón de Estudio busca que cualquier persona pueda estudiar en grupo, también quienes usan solo el teclado o
        un lector de pantalla. Tomamos como referencia las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2,
        nivel AA.
      </p>

      <section aria-labelledby="estado" className="mt-8">
        <h2 id="estado" className="text-lg font-semibold">
          Estado
        </h2>
        <p className="mt-2 leading-relaxed text-piedra">{ESTADO}</p>
      </section>

      <section aria-labelledby="puedes" className="mt-8">
        <h2 id="puedes" className="text-lg font-semibold">
          Lo que puedes hacer
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-6 leading-relaxed text-piedra">
          {PUEDES.map((texto) => (
            <li key={texto}>{texto}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="falta" className="mt-8">
        <h2 id="falta" className="text-lg font-semibold">
          Lo que todavía no está bien
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-6 leading-relaxed text-piedra">
          {FALTA.map((texto) => (
            <li key={texto}>{texto}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="como" className="mt-8">
        <h2 id="como" className="text-lg font-semibold">
          Cómo lo comprobamos
        </h2>
        <p className="mt-2 leading-relaxed text-piedra">
          Con el teclado, con el lector de pantalla NVDA en Windows y con Lighthouse. Más detalles del uso con teclado en{' '}
          <Link to="/ayuda" className="font-semibold text-pino underline">
            Ayuda
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="barrera" className="mt-8">
        <h2 id="barrera" className="text-lg font-semibold">
          ¿Encontraste una barrera?
        </h2>
        <p className="mt-2 leading-relaxed text-piedra">
          Cuéntanos en qué pantalla estabas y qué intentabas hacer en{' '}
          <a href={URL_REPORTE} target="_blank" rel="noreferrer" className="font-semibold text-pino underline">
            el reporte de errores del proyecto (se abre en otra pestaña)
          </a>
          .
        </p>
      </section>

      <p className="mt-8 text-sm text-piedra">
        Última revisión: {ULTIMA_REVISION}. Proyecto Integrador I, Universidad del Valle.
      </p>
    </article>
  )
}
