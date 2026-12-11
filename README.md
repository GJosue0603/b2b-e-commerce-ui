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
| Perfil y usuarios | Conectado en modo `api` | Perfil propio con `GET /v1/usuarios/{id}` y `PUT /v1/usuarios/perfil`; listado administrativo paginado. El listado no expone en la UI el filtro `activo` que admite la API. |
| Categorías | Parcial en modo `api` | Lecturas públicas y CRUD administrativo. El DTO de lectura del backend solo devuelve `id`, `nombre` y `descripcion`, mientras el frontend también espera `activo`; esto afecta el listado y el selector de categorías. La API no tiene reactivación. |
| Productos | Parcial en modo `api` | Listado, detalle, creación, actualización, desactivación, ajustes de inventario y gestión de imágenes. El selector depende de categorías. La respuesta gestionada no incluye `precioRegular` ni `precioPyme`, por lo que la edición general queda bloqueada para no inventar precios. No existe reactivación. |
| Carrito | Conectado en modo `api` | Lectura, agregar, actualizar cantidad, quitar artículo y vaciar. Para habilitarlo, autenticación, catálogo y carrito deben estar en modo `api`. |
| Solicitudes PYME | Parcial en modo `api` | Crear solicitud, historial, detalle, descargar constancia y resolver desde administración. Ante un 401, estas vistas todavía no invalidan la sesión de forma uniforme. No existe un endpoint separado para consultar el estado de una acreditación vigente. |
| Checkout y pagos | Parcial en modo `api` | Crear pago idempotente y solicitar captura. El backend debe configurar URLs HTTPS de retorno y cancelación que lleguen a `/pago/resultado`; sin ese callback, PayPal no completa el retorno al frontend. |
| Pedidos | Conectado en modo API de autenticación | Historial/detalle del comprador y listado/detalle/cambio de estado administrativo. El pedido se crea durante la captura del pago; no hay una acción separada para crear pedidos desde esta pantalla. |
| Reportes y logs | Demo / sin endpoint HTTP | El panel de ventas consume datos locales. No existe una ruta de reportes o logs en los controladores actuales. |

**Estados:** “Conectado” indica que hay un flujo de pantalla que invoca la ruta
con el método y contrato revisados. “Parcial” indica que hay llamadas, pero una
limitación de DTO, UI, sesión o configuración impide completar alguna parte del
flujo. “Demo / sin endpoint HTTP” no representa conexión al backend.

El backend serializa JSON en camelCase y los estados enumerados como strings. El
frontend no debe asumir campos que no estén en el DTO: por ejemplo, los pedidos
no incluyen `pagoId`, nombre/correo del comprador, subtotal ni descuento; los
productos gestionados no incluyen los dos precios administrativos.

### Usuarios y perfil

El perfil API obtiene los datos del usuario autenticado por su ID y guarda con
`PUT /v1/usuarios/perfil`. El body contiene nombre, apellidos y teléfono; el
backend identifica al titular mediante el JWT. El directorio administrativo
usa `GET /v1/usuarios` y requiere un administrador activo. No se debe enviar un
ID de usuario para actualizar el perfil ni usar el decode local del JWT como
validación de identidad.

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

La respuesta de gestión actualmente no contiene `precioRegular` ni `precioPyme`.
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
backend. En la configuración revisada, las claves existen pero sus destinos no
apuntan a la ruta frontend de resultado. El frontend no inventa una aprobación ni
simula el retorno cuando falta esa configuración. Para completar una transacción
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
usa exclusivamente `/v1/pedidos/administracion`. Las transiciones disponibles
son `Pagado → Enviado → Entregado`. La UI no crea pedidos ni vuelve a capturar un
pago desde las pantallas de pedidos.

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
