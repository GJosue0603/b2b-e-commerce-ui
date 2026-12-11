import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Usuario } from '../../../domain'
import type { BuyerProfileInput } from '../../../services'
import { useDemoSession } from '../../../app/demoSession'
import { useAppServices } from '../../../app/services'
import { clearApiAccessToken, getApiAccessToken, setApiAccessToken } from '../../../api/access-token-store'
import { authApi } from '../../../api/services/auth/auth-api'
import { createUsersApi } from '../../../api/services/users'
import { mapApiUser } from '../../../api/mappers/users'
import { ApiHttpError, ApiNetworkError, ApiResponseError } from '../../../api/http-client'
import { getAuthErrorMessage } from '../auth-errors'
import { resolveAuthMode } from '../auth-mode'
import { InvalidApiTokenError, parseApiAuthToken } from '../api-session'
import {
  AuthContext,
  type AuthActionStatus,
  type AuthContextValue,
  type AuthProfileStatus,
  type AuthResult,
  type RegistrationInput,
} from './auth-context'

export interface AuthProviderProps {
  readonly children: ReactNode
}

function failure(message: string): AuthResult {
  return { message, ok: false }
}

function profileErrorMessage(reason: unknown): string {
  if (reason instanceof ApiHttpError) {
    if (reason.status === 403) return 'No tienes permiso para consultar este perfil.'
    if (reason.status === 404) return 'No se encontró el perfil de esta cuenta.'
    if (reason.status === 400) return reason.message || 'La API rechazó la consulta del perfil.'
    return `No se pudo cargar el perfil (HTTP ${reason.status}).`
  }
  if (reason instanceof ApiNetworkError) return 'No se pudo conectar con la API para cargar el perfil.'
  if (reason instanceof ApiResponseError) return reason.message
  return 'No se pudo cargar el perfil. Inténtalo de nuevo.'
}

function profileValidationMessage(reason: ApiHttpError): string {
  if (typeof reason.body === 'string' && reason.body.trim()) return reason.body
  if (isRecord(reason.body)) {
    for (const key of ['message', 'detail', 'title']) {
      const value = reason.body[key]
      if (typeof value === 'string' && value.trim()) return value
    }
  }
  return 'Revisa el nombre, los apellidos y el teléfono.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function AuthProvider({ children }: AuthProviderProps) {
  const authMode = resolveAuthMode()

  return authMode === 'api' ? (
    <ApiAuthProvider>{children}</ApiAuthProvider>
  ) : (
    <DemoAuthProvider>{children}</DemoAuthProvider>
  )
}

function DemoAuthProvider({ children }: AuthProviderProps) {
  const { demoAuth, users } = useAppServices()
  const { selectScenario, state: demoState } = useDemoSession()
  const [identityOverride, setIdentityOverride] = useState<{
    readonly scenarioId: string | undefined
    readonly user: Usuario | null
  }>()
  const [actionStatus, setActionStatus] = useState<AuthActionStatus>('idle')
  const scenarioId =
    demoState.status === 'success'
      ? demoState.data.session.scenario.id
      : undefined

  const scenarioUser =
    demoState.status === 'success' ? demoState.data.session.user : null
  const hasCurrentOverride =
    identityOverride !== undefined && identityOverride.scenarioId === scenarioId
  const user =
    hasCurrentOverride && identityOverride
      ? identityOverride.user
      : scenarioUser
  const status =
    !hasCurrentOverride &&
    (demoState.status === 'idle' || demoState.status === 'loading')
      ? 'loading'
      : 'ready'

  const runAction = useCallback(
    async (action: () => Promise<Usuario>): Promise<AuthResult> => {
      setActionStatus('loading')
      try {
        const nextUser = await action()
        setIdentityOverride({ scenarioId, user: nextUser })
        return {
          ok: true,
          message: 'Operación simulada completada.',
          user: nextUser,
        }
      } catch (reason) {
        return failure(
          reason instanceof Error
            ? reason.message
            : 'No fue posible completar la operación simulada.',
        )
      } finally {
        setActionStatus('idle')
      }
    },
    [scenarioId],
  )

  const signIn = useCallback(
    (email: string, password: string) =>
      runAction(async () => {
        const authentication = await demoAuth.authenticate({ email, password })
        if (!authentication?.user.activo) {
          throw new Error('Las credenciales demostrativas no son válidas.')
        }
        const session = await selectScenario(authentication.scenarioId)
        if (!session?.user) {
          throw new Error('No fue posible iniciar el escenario demostrativo.')
        }
        return session.user
      }),
    [demoAuth, runAction, selectScenario],
  )

  const register = useCallback(
    (input: RegistrationInput) =>
      runAction(() =>
        users.createBuyer({
          apellido1: input.apellido1,
          apellido2: input.apellido2,
          correo: input.correo,
          nombre: input.nombre,
          telefono: input.telefono,
        }),
      ),
    [runAction, users],
  )

  const updateProfile = useCallback(
    (input: BuyerProfileInput) => {
      if (!user) return Promise.resolve(failure('No hay una sesión autenticada.'))
      return runAction(() => users.updateProfile(user.id, input))
    },
    [runAction, user, users],
  )

  const signOut = useCallback(async () => {
    setIdentityOverride({ scenarioId, user: null })
    await selectScenario('visitor')
  }, [scenarioId, selectScenario])

  const unsupportedEmailAction = useCallback(
    async () =>
      failure('La verificación por correo solo está disponible en modo API.'),
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      actionStatus,
      authMode: 'demo',
      profileError: null,
      profileStatus: 'ready',
      reloadProfile: () => {},
      register,
      resendVerificationCode: unsupportedEmailAction,
      signIn,
      signOut,
      status,
      updateProfile,
      user,
      verifyEmail: unsupportedEmailAction,
    }),
    [
      actionStatus,
      register,
      signIn,
      signOut,
      status,
      unsupportedEmailAction,
      updateProfile,
      user,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

function ApiAuthProvider({ children }: AuthProviderProps) {
  const [apiSession, setApiSession] = useState<ReturnType<
    typeof parseApiAuthToken
  > | null>(() => {
    const token = getApiAccessToken()
    if (!token) return null
    try {
      return parseApiAuthToken(token)
    } catch {
      clearApiAccessToken()
      return null
    }
  })
  const [actionStatus, setActionStatus] = useState<AuthActionStatus>('idle')
  const [profileUser, setProfileUser] = useState<ReturnType<typeof mapApiUser> | null>(null)
  const [profileStatus, setProfileStatus] = useState<AuthProfileStatus>(() => apiSession ? 'loading' : 'ready')
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileReloadKey, setProfileReloadKey] = useState(0)

  const reloadProfile = useCallback(() => {
    setProfileStatus('loading')
    setProfileError(null)
    setProfileReloadKey((current) => current + 1)
  }, [])

  useEffect(() => {
    if (!apiSession) return

    const controller = new AbortController()
    void createUsersApi().getUserById(apiSession.user.id, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return
        if (!response) throw new ApiResponseError('La API no devolvió el perfil del usuario.')
        const mapped = mapApiUser(response)
        setProfileUser({
          ...mapped,
          id: apiSession.user.id,
          correo: apiSession.user.correo,
          rol: apiSession.user.rol,
          activo: apiSession.user.activo,
        })
        setProfileStatus('ready')
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        if (reason instanceof ApiHttpError && reason.status === 401) {
          clearApiAccessToken()
          setProfileUser(null)
          setProfileStatus('ready')
          setProfileError(null)
          setApiSession(null)
          return
        }
        setProfileError(profileErrorMessage(reason))
        setProfileStatus('error')
      })
    return () => controller.abort()
  }, [apiSession, profileReloadKey])

  useEffect(() => {
    if (!apiSession) return

    let timeout: number
    const expireSession = () => {
      const remaining = apiSession.expiresAt - Date.now()
      if (remaining > 0) {
        timeout = window.setTimeout(
          expireSession,
          Math.min(remaining, 2_147_483_647),
        )
        return
      }
      clearApiAccessToken()
      setProfileUser(null)
      setProfileStatus('ready')
      setProfileError(null)
      setApiSession(null)
    }

    timeout = window.setTimeout(
      expireSession,
      Math.min(
        Math.max(apiSession.expiresAt - Date.now(), 0),
        2_147_483_647,
      ),
    )
    return () => {
      window.clearTimeout(timeout)
    }
  }, [apiSession])

  const runApiAction = useCallback(
    async (
      operation: 'login' | 'register' | 'verify' | 'resend',
      action: () => Promise<AuthResult>,
    ): Promise<AuthResult> => {
      setActionStatus('loading')
      try {
        return await action()
      } catch (reason) {
        return failure(
          reason instanceof InvalidApiTokenError
            ? reason.message
            : getAuthErrorMessage(reason, operation, 'api'),
        )
      } finally {
        setActionStatus('idle')
      }
    },
    [],
  )

  const signIn = useCallback(
    (email: string, password: string) =>
      runApiAction('login', async () => {
        const token = await authApi.login({
          contrasena: password,
          correo: email.trim(),
        })
        const session = parseApiAuthToken(token)
        setApiAccessToken(token, session.expiresAt)
        setProfileUser(null)
        setProfileStatus('loading')
        setProfileError(null)
        setApiSession(session)
        return { message: 'Sesión iniciada.', ok: true, user: session.user }
      }),
    [runApiAction],
  )

  const register = useCallback(
    (input: RegistrationInput) =>
      runApiAction('register', async () => {
        const message = await authApi.register({
          apellido1: input.apellido1.trim(),
          apellido2: input.apellido2.trim(),
          contrasena: input.password,
          correo: input.correo.trim(),
          nombre: input.nombre.trim(),
          telefono: input.telefono.trim(),
        })
        return { message, ok: true }
      }),
    [runApiAction],
  )

  const verifyEmail = useCallback(
    (email: string, code: string) =>
      runApiAction('verify', async () => {
        await authApi.verifyEmail({ codigo: code.trim(), correo: email.trim() })
        return {
          message: 'El correo se verificó correctamente. Ahora puedes iniciar sesión.',
          ok: true,
        }
      }),
    [runApiAction],
  )

  const resendVerificationCode = useCallback(
    (email: string) =>
      runApiAction('resend', async () => ({
        message: await authApi.resendCode(email.trim()),
        ok: true,
      })),
    [runApiAction],
  )

  const updateProfile = useCallback(
    async (input: BuyerProfileInput): Promise<AuthResult> => {
      if (!apiSession) return failure('No hay una sesión autenticada.')
      setActionStatus('loading')
      try {
        const response = await createUsersApi().updateProfile({
          nombre: input.nombre.trim(),
          apellido1: input.apellido1.trim(),
          apellido2: input.apellido2.trim(),
          telefono: input.telefono.trim(),
        })
        if (!response) throw new ApiResponseError('La API no devolvió el perfil actualizado.')
        const mapped = mapApiUser(response)
        const nextProfile = {
          ...mapped,
          id: apiSession.user.id,
          correo: apiSession.user.correo,
          rol: apiSession.user.rol,
          activo: apiSession.user.activo,
        }
        setProfileUser(nextProfile)
        setProfileError(null)
        setProfileStatus('ready')
        return { ok: true, message: 'El perfil se actualizó correctamente.', user: nextProfile }
      } catch (reason) {
        if (reason instanceof ApiHttpError && reason.status === 401) {
          clearApiAccessToken()
          setProfileUser(null)
          setProfileStatus('ready')
          setProfileError(null)
          setApiSession(null)
          return failure('La sesión expiró. Inicia sesión nuevamente.')
        }
        if (reason instanceof ApiHttpError && reason.status === 403) {
          return failure('No tienes permiso para actualizar este perfil.')
        }
        if (reason instanceof ApiHttpError && reason.status === 400) {
          return failure(profileValidationMessage(reason))
        }
        if (reason instanceof ApiNetworkError) {
          return failure('No se pudo conectar con la API. Comprueba que el backend esté disponible.')
        }
        return failure(profileErrorMessage(reason))
      } finally {
        setActionStatus('idle')
      }
    },
    [apiSession],
  )

  const signOut = useCallback(async () => {
    clearApiAccessToken()
    setProfileUser(null)
    setProfileStatus('ready')
    setProfileError(null)
    setApiSession(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      actionStatus,
      authMode: 'api',
      profileError,
      profileStatus,
      reloadProfile,
      register,
      resendVerificationCode,
      signIn,
      signOut,
      status: 'ready',
      updateProfile,
      user: profileUser ?? apiSession?.user ?? null,
      verifyEmail,
    }),
    [
      actionStatus,
      apiSession,
      profileError,
      profileStatus,
      profileUser,
      reloadProfile,
      register,
      resendVerificationCode,
      signIn,
      signOut,
      updateProfile,
      verifyEmail,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
