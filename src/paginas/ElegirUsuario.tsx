import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { completarConGoogle, ErrorApi } from '../api/usuarios.ts'
import { Campo } from '../componentes/Campo.tsx'
import { btnPrimario, btnSecundario, tarjeta, textoSecundario, tituloPagina } from '../estilos.ts'
import { cerrarAuth, tokenActual } from '../firebase/ingresar.ts'
import { destinoPedido } from '../sesion/destino.ts'
import { normalizarNombreUsuario, validarNombreUsuario } from '../sesion/validar-registro.ts'
import { useSesion } from '../sesion/use-sesion.ts'
import { useTitulo } from '../use-titulo.ts'

type Fase = 'vacio' | 'cargando' | 'error' | 'exito'

export function ElegirUsuario() {
  useTitulo('Elige tu nombre de usuario')
  const navigate = useNavigate()
  const location = useLocation()
  const destino = destinoPedido(location.state)
  const { estado, reintentar } = useSesion()
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [fase, setFase] = useState<Fase>('vacio')
  const [mensaje, setMensaje] = useState('')

  async function cancelar() {
    await cerrarAuth()
    navigate('/ingreso', { replace: true })
  }

  useEffect(() => {
    if (fase === 'cargando' || fase === 'exito') return
    function alTeclado(evento: globalThis.KeyboardEvent) {
      if (evento.key !== 'Escape') return
      evento.preventDefault()
      void cerrarAuth().then(() => navigate('/ingreso', { replace: true }))
    }
    document.addEventListener('keydown', alTeclado)
    return () => document.removeEventListener('keydown', alTeclado)
  }, [fase, navigate])

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (fase === 'cargando' || fase === 'exito') return
    const encontrado = validarNombreUsuario(nombre)
    if (encontrado) {
      setError(encontrado)
      setMensaje('Revisa el nombre de usuario.')
      setFase('error')
      document.getElementById('nombreUsuario')?.focus()
      return
    }

    setError('')
    setMensaje('')
    setFase('cargando')
    try {
      const token = await tokenActual()
      await completarConGoogle(token, normalizarNombreUsuario(nombre))
      await reintentar()
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.campos.nombreUsuario) setError(fallo.campos.nombreUsuario)
      setMensaje(
        fallo instanceof Error
          ? fallo.message
          : 'No pudimos guardar el nombre de usuario. Inténtalo de nuevo.',
      )
      setFase('error')
      document.getElementById('nombreUsuario')?.focus()
      return
    }

    setMensaje(destino === '/panel' ? 'Nombre de usuario listo. Entrando al panel.' : 'Nombre de usuario listo. Entrando a la sala.')
    setFase('exito')
    navigate(destino, { state: { cuentaCreada: true } })
  }

  if (estado.tipo === 'cargando') {
    return (
      <>
        <h1 className={tituloPagina}>Nombre de usuario</h1>
        <p className="mt-3" aria-busy="true">
          Revisando tu sesión.
        </p>
      </>
    )
  }

  if (estado.tipo === 'sin-sesion') {
    return (
      <>
        <h1 className={tituloPagina}>Nombre de usuario</h1>
        <p className="mt-3 max-w-prose">Entra con Google para elegir tu nombre de usuario.</p>
        <p className="mt-4">
          <Link to="/ingreso" className="text-pino underline">
            Ir a ingreso
          </Link>
        </p>
      </>
    )
  }

  if (estado.tipo === 'error') {
    return (
      <>
        <h1 className={tituloPagina}>Nombre de usuario</h1>
        <p id="mensaje-usuario" className="mt-3 text-aviso">
          {estado.mensaje}
        </p>
        <button
          type="button"
          onClick={() => void reintentar()}
          aria-describedby="mensaje-usuario"
          className={`${btnPrimario} mt-4`}
        >
          Reintentar
        </button>
      </>
    )
  }

  if (estado.perfilCompleto) {
    return (
      <>
        <h1 className={tituloPagina}>Nombre de usuario</h1>
        <p className="mt-3">Tu cuenta ya tiene nombre de usuario.</p>
        <p className="mt-4">
          <Link to="/panel" className="text-pino underline">
            Ir al panel
          </Link>
        </p>
      </>
    )
  }

  const ocupado = fase === 'cargando' || fase === 'exito'

  return (
    <>
      <h1 className={tituloPagina}>Elige tu nombre de usuario</h1>
      <p className={textoSecundario}>Es obligatorio para continuar. Es el nombre que verán los demás en las salas.</p>
      {estado.tipo === 'lista' && estado.correo && (
        <p className="mt-2 text-sm text-piedra">
          Entraste como <span className="font-semibold text-tinta">{estado.correo}</span>
        </p>
      )}
      {fase === 'exito' ? (
        <p className="mt-6 text-exito" role="status">
          {mensaje}
        </p>
      ) : (
        <form className={`${tarjeta} mt-6`} aria-busy={fase === 'cargando'} noValidate onSubmit={enviar}>
          <div aria-live="polite">
            {mensaje && <p className={fase === 'error' ? 'text-aviso' : undefined}>{mensaje}</p>}
          </div>
          <Campo
            id="nombreUsuario"
            etiqueta="Nombre de usuario"
            autoComplete="username"
            ayuda="De 3 a 30 caracteres. Empieza con una letra. Puedes usar espacios entre palabras, por ejemplo «Ana Ruiz»."
            valor={nombre}
            error={error}
            deshabilitado={ocupado}
            onChange={(valor) => {
              setNombre(valor)
              setError('')
            }}
          />
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={ocupado}
              className={btnPrimario}
            >
              {fase === 'cargando' ? 'Guardando…' : 'Continuar'}
            </button>
            <button
              type="button"
              onClick={() => void cancelar()}
              disabled={ocupado}
              className={btnSecundario}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </>
  )
}
