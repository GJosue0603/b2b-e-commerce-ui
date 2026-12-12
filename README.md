# NexoTech

Frontend de una plataforma de comercio electrónico B2B construido con React,
TypeScript y Vite. Puede ejecutarse de dos formas:

- **Demo:** usa datos locales y no necesita el backend.
- **API:** conecta autenticación, catálogo, carrito, usuarios y categorías con el
  backend ASP.NET Core y MongoDB.

## Requisitos

- Node.js `^20.19.0` o `>=22.12.0`.
- npm `10` o superior.
- Para el modo API: .NET SDK 10, MongoDB y el repositorio del backend.

Comprueba las versiones instaladas:

```bash
node --version
npm --version
dotnet --version
```

## Inicio rápido: modo demo

No requiere variables de entorno ni servicios externos.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`.

### Usuarios demo

| Perfil | Correo | Contraseña |
| --- | --- | --- |
| Comprador | `camila.regular@nexotech.demo.test` | `Comprador123!` |
| Comprador PYME | `diego.pyme@nexotech.demo.test` | `CompradorPyme123!` |
| Vendedor | `vendedor@nexotech.demo.test` | `Vendedor123!` |
| Administrador | `admin@nexotech.demo.test` | `Admin123!` |

Estas cuentas solo existen en el frontend y no funcionan contra la API.

## Ejecución con el backend

Se recomienda mantener ambos repositorios en la misma carpeta:

```text
proyectos/
├── b2b-e-commerce-backend/
└── b2b-e-commerce-ui-migration/
```

### 1. Configurar el backend

En `b2b-e-commerce-backend`, crea los archivos locales a partir de sus
plantillas:

```bash
cp env.example .env
cp src/b2b-e-commerce-api/appSettings.yaml.token src/b2b-e-commerce-api/appSettings.yaml
cp src/b2b-e-commerce-email-worker/appSettings.yaml.token src/b2b-e-commerce-email-worker/appSettings.yaml
```

En PowerShell, usa `Copy-Item` en lugar de `cp`.

Completa únicamente con valores autorizados:

- `.env`: token de LocalStack.
- API `appSettings.yaml`: secreto JWT, conexión de MongoDB y nombre de base de
  datos.
- Worker `appSettings.yaml`: conexión SQS y SMTP.

No publiques estos archivos ni copies secretos en el README. Consulta el
`README.md` del repositorio `b2b-e-commerce-backend` para configurar MongoDB,
LocalStack y el envío de correos.

### 2. Iniciar servicios del backend

Para usar registro y verificación por correo, inicia LocalStack:

```bash
cd ../b2b-e-commerce-backend
docker compose up -d
```

Inicia la API con el perfil HTTPS:

```bash
dotnet run --project src/b2b-e-commerce-api/b2b-e-commerce-api.csproj --launch-profile https
```

La API debe responder en:

- API: `https://localhost:7053`
- Swagger: `https://localhost:7053/swagger`

Para completar el registro por correo, inicia también el worker en otra
terminal:

```bash
dotnet run --project src/b2b-e-commerce-email-worker/b2b-e-commerce-email-worker.csproj
```

El login de cuentas ya verificadas no requiere ejecutar el worker.

### 3. Configurar el frontend

Regresa al repositorio del frontend:

```bash
cd ../b2b-e-commerce-ui-migration
cp .env.example .env
```

Edita `.env` con estos valores:

```dotenv
VITE_API_BASE_URL=/v1
VITE_AUTH_MODE=api
VITE_CATALOG_DATA_MODE=api
VITE_CART_DATA_MODE=api
VITE_PAYPAL_RETURN_CONFIGURED=false
```

`/v1` utiliza el proxy de Vite configurado hacia
`https://localhost:7053`. El certificado local se acepta únicamente desde el
proxy de desarrollo.

### 4. Iniciar el frontend

```bash
npm install
npm run dev
```

Abre `http://localhost:5173` e inicia sesión con una cuenta activa de MongoDB.
Las cuentas demo no funcionan cuando `VITE_AUTH_MODE=api`.

## Qué está conectado a la API

Las vistas usan la API solo cuando su modo correspondiente está configurado en
`api`. Esta tabla describe el estado del código y sus contratos; no significa que
se haya validado una instancia desplegada.

| Módulo | Estado de conexión | Rutas consumidas / limitaciones |
| --- | --- | --- |
| Autenticación | Conectado en modo `api` | Registro, login, verificación de correo y reenvío de código. |
| Perfil y usuarios | Implementación API disponible | Perfil propio con `GET /v1/usuarios/{id}` y `PUT /v1/usuarios/perfil`; listado administrativo paginado y filtro servidor `activo`. No se ha hecho verificación HTTP real. |
| Categorías | Implementación API disponible | Lecturas usan el DTO `id`, `nombre`, `descripcion`; el estado y auditoría se muestran como desconocidos si faltan. Lectura de activas, filtro administrativo `activo=false` y CRUD administrativo. La API no tiene reactivación. |
| Productos | Implementación parcial | Listado, detalle, creación, actualización, desactivación, ajustes de inventario y gestión de imágenes. Gestión conserva paginación; búsqueda y categoría son filtros backend; inventario se filtra solo en la página recibida. La edición requiere los precios regular y PYME de la vista de gestión. No existe reactivación. |
| Carrito | Conectado en modo `api` | Lectura, agregar, actualizar cantidad, quitar artículo y vaciar. Para habilitarlo, autenticación, catálogo y carrito deben estar en modo `api`. |
| Solicitudes PYME | Implementación parcial en modo `api` | Crear solicitud, historial, detalle, descargar constancia y resolver desde administración. No existe un endpoint separado para consultar el estado de una acreditación vigente. No se ha hecho verificación HTTP real. |
| Checkout y pagos | Bloqueado hasta validar prerrequisitos | `POST /v1/pagos` idempotente y captura están implementados; el flujo requiere URLs HTTPS `PayPal:ReturnUrl` y `PayPal:CancelUrl` que regresen a `/pago/resultado`. La presencia de parámetros PayPal no confirma el pago. |
| Pedidos | Rutas existentes, flujo incompleto | Hay historial/detalle del comprador y rutas administrativas. El pedido se crea durante la captura del pago; no hay una acción separada para crear pedidos desde esta pantalla. La integración de pagos depende de la configuración de retorno PayPal. |
| Reportes y logs | Demo / sin endpoint HTTP | El panel de ventas consume datos locales. No existe una ruta de reportes o logs en los controladores actuales. |

**Estados:** la tabla describe código y contratos revisados; no certifica que una
instancia desplegada responda ni que un flujo haya sido validado por HTTP real.
“Implementación parcial” y “Bloqueado” señalan limitaciones de DTO o
configuración pendientes.

El backend serializa JSON en camelCase y los estados enumerados como strings. El
frontend no debe asumir campos que no estén en el DTO: por ejemplo, los pedidos
no incluyen `pagoId`, nombre/correo del comprador, subtotal ni descuento; los
productos gestionados no incluyen los dos precios administrativos.

### Guía para revisar y probar la integración

La rama implementa los clientes y flujos de frontend para los endpoints
existentes. Para confirmar una integración real se necesita iniciar el backend
y sus dependencias y probar con una cuenta y datos de prueba controlados.

1. Inicia API, MongoDB, LocalStack y el worker de correo siguiendo los pasos de
   [Ejecución con el backend](#ejecución-con-el-backend).
2. Configura `VITE_API_BASE_URL=/v1` y `VITE_AUTH_MODE=api`,
   `VITE_CATALOG_DATA_MODE=api` y `VITE_CART_DATA_MODE=api`. Mantén
   `VITE_PAYPAL_RETURN_CONFIGURED=false` hasta cumplir los prerrequisitos de
   PayPal indicados abajo.
3. Registra una cuenta con un teléfono válido, verifica el código recibido por
   correo e inicia sesión. Prueba también cerrar y restaurar la sesión al
   recargar la misma pestaña.
4. Como comprador, revisa el catálogo y el detalle; agrega productos al carrito,
   cambia cantidades, elimina artículos y vacía el carrito. Comprueba estados
   vacíos, errores y disponibilidad.
5. Como vendedor o administrador, revisa el listado y detalle de productos,
   creación/edición, ajustes de inventario e imágenes. Prueba categorías,
   solicitudes PYME, constancias y resolución administrativa con los roles
   correspondientes.
6. Como comprador y administrador, revisa historial/detalle de pedidos y las
   transiciones de estado permitidas. El pedido se genera al capturar un pago;
   no se crea desde el historial.
7. Prueba PayPal Sandbox solo cuando estén configurados y accesibles los
   callbacks HTTPS de retorno y cancelación, además de las dependencias
   requeridas por el backend. No uses una cuenta ni credenciales de PayPal real.

Las pruebas automatizadas se pueden ejecutar por módulo:

```bash
npm run test -- src/features/auth/auth-api-mode.test.tsx
npm run test -- src/features/cart/state/cart-api-provider.test.tsx
npm run test -- src/features/accreditation/api-accreditation-flow.test.tsx
npm run test -- src/features/orders/pages/api-my-orders.test.tsx src/features/admin/pages/api-admin-orders.test.tsx
npm run test -- src/features/checkout/payment-api-flow.test.tsx
npm run typecheck
npm run lint
```

Para ejecutar toda la suite usa `npm run test`. Las pruebas automatizadas
verifican contratos, estados y acciones del frontend; no certifican la
disponibilidad del backend, MongoDB, correo, LocalStack/S3 ni PayPal.

### Qué revisar especialmente

- **Teléfono en el registro:** el frontend comprueba el formato, los separadores
  permitidos y que haya entre 7 y 15 dígitos (`+` o prefijo `00` opcional,
  espacios, paréntesis y guiones). El backend hace la validación telefónica
  completa y usa Costa Rica como región predeterminada cuando no se indica un
  prefijo internacional. Si el backend rechaza el número, la interfaz muestra
  el detalle de HTTP 400 que devuelve la API cuando está disponible. Prueba con
  números autorizados y revisa la respuesta en Network si falla el registro.
- **Contraseña:** en el registro, frontend y backend exigen al menos ocho
  caracteres, una letra, una mayúscula y un número. En el inicio de sesión el
  frontend solo exige que el campo no esté vacío, para no bloquear cuentas
  existentes por las reglas actuales de creación.
- **Entrega del código de verificación:** durante una prueba manual se observó
  un error relacionado con un certificado y no llegó el código al correo. La
  causa y la relación con el sistema operativo no están confirmadas; no se debe
  atribuir el problema a macOS sin más evidencia. Para reproducirlo, revisar
  los registros del worker de correo, la cola SQS de LocalStack y la conexión
  SMTP/TLS, incluida la confianza del certificado y la carpeta de correo no
  deseado. Repetir con un buzón de prueba autorizado.
- **PayPal:** la aplicación obtiene los datos del pago de `POST /v1/pagos` y
  confirma la captura con el endpoint correspondiente. El botón se mantiene
  bloqueado hasta preparar los callbacks HTTPS públicos `PayPal:ReturnUrl` y
  `PayPal:CancelUrl`. Cambiar
  `VITE_PAYPAL_RETURN_CONFIGURED=true` solo confirma manualmente esa
  configuración; no la valida ni la crea.
- **Reactivación:** el backend expone desactivación lógica de productos y
  categorías, pero no endpoints para reactivarlos. No se debe simular la
  reactivación desde la UI.
- **Precios de administración:** el formulario admite importe PYME o porcentaje de descuento.
  La API recibe los precios finales en colones.

Antes de aprobar, confirma que los contratos usados por cada flujo coincidan
con los DTO actuales del backend, que las rutas protegidas se prueben con el rol
correcto y que los cambios no incluyan secretos, configuraciones locales ni
cambios del repositorio backend.

### Usuarios y perfil

El perfil API obtiene los datos del usuario autenticado por su ID y guarda con
`PUT /v1/usuarios/perfil`. El body contiene nombre, apellidos y teléfono; el
backend identifica al titular mediante el JWT. El directorio administrativo
usa `GET /v1/usuarios` y requiere un administrador activo. No se debe enviar un
ID de usuario para actualizar el perfil ni usar el decode local del JWT como
validación de identidad.

En modo API, un administrador puede activar o inactivar otras cuentas con
`PUT /v1/usuarios/{usuarioId}/estado` y el campo booleano `activo`. El servidor
comprueba el estado de la cuenta al validar el JWT.

### Categorías y productos

El catálogo público envía búsqueda, categoría y paginación al backend. Los
filtros de precio/disponibilidad y el ordenamiento se aplican localmente a los
productos de la página recibida, así que no representan necesariamente todo el
catálogo. La API pública no ofrece esos filtros como parámetros.

La gestión de productos usa `gestion=true`. El inventario se modifica con el
endpoint de ajustes como delta; no se usa el `PUT` del producto para simular un
ajuste. La carga de imágenes usa `multipart/form-data` con el campo repetido
`imagenes`. El backend limita cada archivo a 5 MiB y el total a seis imágenes,
acepta JPEG, PNG y WebP, y requiere que MongoDB y LocalStack/S3 estén activos y
configurados. Las imágenes se leen desde las rutas públicas del producto.

La respuesta de gestión incluye `precioRegular` y `precioPyme`.
La UI bloquea guardar la edición general si faltan esos valores; `precioAplicable`
no sustituye a ninguno de ellos. La desactivación es lógica y no existe ruta de
reactivación.

### Checkout y pagos

Con `VITE_AUTH_MODE`, `VITE_CATALOG_DATA_MODE` y `VITE_CART_DATA_MODE` en `api`,
el checkout inicia `POST /v1/pagos` con el JWT y un `Idempotency-Key` UUID, sin
enviar total ni artículos. El backend calcula el monto y el tipo de cambio. La
aprobación ocurre en la página segura de PayPal. Al regresar,
`POST /v1/pagos/{pagoId}/captura` confirma la captura; el frontend no llama
endpoints de pedidos ni vacía el carrito por separado. Los montos CRC/USD y la
tasa que se muestran provienen de la respuesta de pagos de la API.

El backend debe configurar `PayPal:ReturnUrl` y `PayPal:CancelUrl` con URLs
HTTPS públicas que lleguen a `/pago/resultado` (la URL de cancelación debe
identificar explícitamente la cancelación, por ejemplo `?cancel=true`). El Vite
local de esta guía sirve en HTTP y no satisface ese callback; se requiere un
frontend HTTPS accesible desde PayPal Sandbox y configurar esas URLs en el
backend. La pantalla mantiene el botón bloqueado salvo que
`VITE_PAYPAL_RETURN_CONFIGURED=true`; esta confirmación manual no verifica la
configuración del backend por HTTP. El frontend no inventa una aprobación ni simula el retorno cuando falta
esa configuración. Para completar una transacción
también hacen falta credenciales de PayPal Sandbox, MongoDB transaccional e
índices requeridos por el backend. No se debe probar contra PayPal real como
sustituto de estas validaciones.

La pantalla de resultado usa el `pagoId` guardado y la respuesta del endpoint de
captura; los parámetros de éxito recibidos en la URL no prueban que el pago se
haya aprobado. El endpoint de captura crea el pedido y actualiza el carrito en el
backend.

### Solicitudes PYME y pedidos

Las solicitudes PYME usan las rutas de creación, listado, detalle, constancia y
resolución disponibles en el backend. El comprador consulta únicamente sus
solicitudes; la administración usa las rutas protegidas correspondientes. La
API no ofrece una ruta separada para consultar una acreditación vigente.

El historial del comprador usa las rutas propias de pedidos; la administración
usa exclusivamente `/v1/pedidos/administracion`. Un administrador puede corregir
el estado en ambos sentidos entre `Pagado`, `Enviado` y `Entregado`. La UI envía
`estadoAnterior` y `estado` después de confirmar. Ante un conflicto HTTP 409,
recarga los datos. El cambio conserva el pago y el inventario.

Los pedidos y las solicitudes PYME muestran el perfil de la operación cuando
está disponible. Los registros anteriores admiten la ausencia de `usuario`.

El JWT se conserva en `sessionStorage`: al recargar la misma pestaña se restaura la sesión mientras el token siga vigente. Cerrar sesión elimina el token guardado. Cerrar la pestaña finaliza su almacenamiento de sesión.

## Variables de entorno

| Variable | Valores | Descripción |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/v1` | Ruta base de la API mediante el proxy local. |
| `VITE_AUTH_MODE` | `demo` / `api` | Fuente de autenticación. |
| `VITE_CATALOG_DATA_MODE` | `demo` / `api` | Fuente de productos y categorías. |
| `VITE_CART_DATA_MODE` | `demo` / `api` | Fuente del carrito. |

Para usar el carrito real, las tres variables de modo deben estar en `api`.
Después de cambiar `.env`, reinicia Vite.

`VITE_PAYPAL_RETURN_CONFIGURED` permanece en `false` de forma predeterminada y
bloquea el inicio de pagos. Solo debe cambiarse a `true` después de comprobar
que el backend tiene configuradas las URLs HTTPS de retorno y cancelación
descritas abajo; esa variable no valida ni configura el backend.

Las variables indicadas seleccionan los modos; no habilitan por sí solas los
servicios externos del backend. No copies valores secretos al README, a pruebas
ni a reportes. Las claves de retorno de PayPal, JWT, MongoDB, LocalStack/S3 y
SMTP se configuran únicamente en los archivos locales del backend.

## Comandos útiles

| Comando | Uso |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run build` | Valida TypeScript y genera `dist/`. |
| `npm run preview` | Sirve localmente el build. |
| `npm run test` | Ejecuta las pruebas. |
| `npm run typecheck` | Comprueba los tipos. |
| `npm run lint` | Ejecuta ESLint. |

Validación recomendada antes de integrar cambios:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Solución de problemas

### El frontend muestra un error de red

- Confirma que la API esté activa en `https://localhost:7053`.
- Confirma que el frontend esté abierto desde `http://localhost:5173`.
- Reinicia Vite después de modificar `.env`.

### El login devuelve 401

- Las cuentas demo no existen en MongoDB.
- Usa una cuenta activa y verificada del backend.
- Verifica el correo y la contraseña; las contraseñas se almacenan como hashes
  PBKDF2 y no pueden recuperarse en texto plano.

### El registro no envía el código

- Confirma que LocalStack y el Email Worker estén ejecutándose.
- Revisa la configuración SQS y SMTP del backend.

### Una ruta administrativa devuelve 401 o 403

- Inicia sesión con una cuenta activa.
- Confirma que el usuario tenga el rol requerido en MongoDB.

### El navegador rechaza el certificado

Abre `https://localhost:7053/swagger` y acepta el certificado de desarrollo, o
confía en el certificado local de .NET:

```bash
dotnet dev-certs https --trust
```

## Seguridad

- `.env` y `.env.*` están ignorados por Git, excepto `.env.example`.
- No subas contraseñas, tokens, JWT ni cadenas de conexión.
- Usa únicamente credenciales de desarrollo autorizadas.
