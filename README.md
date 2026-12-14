# Gimnasio del Cerebro

Reconstrucción integral de la presencia digital de **Gimnasio del Cerebro**: sitio público, catálogo de entrenamientos, blog, contacto conectado a CRM y panel administrativo.

## Stack

- React 19 + TypeScript
- vinext (App Router compatible) + Vite
- Tailwind CSS 4 y CSS de diseño propio
- Cloudflare Worker
- Cloudflare D1 + Drizzle ORM
- Cloudflare R2 para biblioteca multimedia
- Zod para validaciones
- bcryptjs para verificación de contraseñas
- Cookies HttpOnly firmadas para la sesión administrativa

La persistencia usa D1/SQLite porque es el motor transaccional nativo de la plataforma Sites donde se publica esta versión. La capa de repositorio está separada de la interfaz para permitir una migración posterior a PostgreSQL sin rehacer los componentes.

## Arquitectura

```text
app/
  (public)/                 # Home y rutas públicas
  admin/                    # Dashboard, CRM y CMS
  api/                      # REST pública y administrativa
  components/               # Componentes reutilizables
db/
  repository.ts             # Acceso y seeds persistentes
  schema.ts                 # Modelos Drizzle
drizzle/                    # Migraciones versionadas
lib/
  auth.ts                   # Sesiones y autenticación
  whatsapp.ts               # URLs contextuales oficiales
public/
  images/                   # Imágenes editoriales generadas
  logos/                    # Logos oficiales aportados
worker/                     # Entrada Cloudflare Worker
```

## Rutas públicas

- `/`
- `/entrenamientos`
- `/entrenamientos/:slug`
- `/blog`
- `/blog/:slug`
- `/contacto`
- `/login`

## Rutas administrativas

- `/admin`
- `/admin/crm`
- `/admin/crm/:id`
- `/admin/entrenamientos`
- `/admin/blog`
- `/admin/testimonios`
- `/admin/contenido`
- `/admin/media`
- `/admin/usuarios`
- `/admin/configuracion`

## Modelos de datos

`User`, `Contact`, `ContactNote`, `ContactActivity`, `Training`, `BlogPost`, `BlogCategory`, `BlogTag`, `Testimonial`, `MediaAsset` y `SiteSetting`.

Las migraciones incluyen índices para las consultas frecuentes de CRM, entrenamientos, blog y actividad.

## Desarrollo

Requiere Node.js `>=22.13.0`.

```bash
npm install
npm run dev
```

Validación completa:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Generar migraciones después de modificar `db/schema.ts`:

```bash
npm run db:generate
```

## Configuración administrativa

Copiar `.env.example` y configurar las variables en el entorno local o en Sites:

```env
ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_PASSWORD_HASH=
SESSION_SECRET=
WHATSAPP_NUMBER=543813004167
SITE_URL=
DATABASE_URL=
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.6-luna
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_CONSULTATION_LINK=https://buy.stripe.com/...
STRIPE_CONSULTATION_AMOUNT_CENTS=
STRIPE_CONSULTATION_CURRENCY=USD
HOTMART_WEBHOOK_TOKEN=
TERMS_VERSION=2026-08-31
```

En producción puedes guardar una contraseña de al menos 8 caracteres como secreto en `ADMIN_PASSWORD`. Si prefieres administrar únicamente el hash, genéralo así:

```bash
npm run admin:hash -- "una-contraseña-segura"
```

Usa el resultado como `ADMIN_PASSWORD_HASH`. Si existen ambas variables, `ADMIN_PASSWORD` tiene prioridad. `SESSION_SECRET` debe ser un valor aleatorio largo.

El usuario definido por `ADMIN_EMAIL` y `ADMIN_PASSWORD` (o `ADMIN_PASSWORD_HASH`) se crea o sincroniza automáticamente como `SUPERADMIN`, incluso si ya existía con otro identificador interno. Desde **Administración → Equipo y vendedores** puede crear usuarios adicionales con rol Editor o Comercial, cambiar contraseñas y desactivar accesos. Las sesiones se invalidan si el usuario queda inactivo o cambia su contraseña, correo o rol.

### Operación diaria

- En **Mi jornada** encontrarás las solicitudes de cita y los bloqueos de disponibilidad. En **Contactos** elige a la persona responsable del seguimiento y la fecha de la próxima gestión.
- En **Equipo y vendedores** el perfil de ventas permite gestionar cobros, contactos, agenda y compradores. Admite consulta de inventario. Solo administración ajusta existencias, gestiona el equipo, vincula WhatsApp y accede a visitantes.
- En **Publicaciones** crea un borrador, edita el contenido y selecciona Publicado cuando esté listo. El estado Oculto permite retirarlo temporalmente. Eliminar retira el registro del listado y conserva su historial en la base de datos.
- En **Inventario**, introduce el total acumulado de cada producto, incluidas sus ventas verificadas. Un campo vacío indica que no se limita la cantidad. Una venta verificada equivale a una unidad. Pasa a Reembolsado para devolver esa unidad. Un pago ya cobrado en un proveedor externo se concilia aunque agote el inventario. Si vendes por enlaces externos, coordina también la disponibilidad con el proveedor.
- En **Configuración**, guarda las direcciones de redes sociales o sus nombres de usuario. Los perfiles vacíos se ocultan.

## CRM

El formulario público valida la información en frontend y backend, crea un `Contact` con `source = website_contact` y `status = NEW`, y registra la actividad de creación. El panel permite buscar, filtrar, abrir la ficha, cambiar el estado, programar seguimiento, añadir notas y abrir WhatsApp.

## CMS

- Entrenamientos: creación y edición completa, imagen/logo, portada, PDF descargable, orden y estados publicado/oculto.
- Blog: creación y edición, imagen principal, PDF adjunto, autor, contenido y estados publicado/archivado.
- Home: mensajes del hero y CTA final administrables.
- Configuración: datos generales y redes.
- Media: subida validada a R2 en Cloudflare o PostgreSQL en Seenode.
- Testimonios: alta y edición de testimonios, miniatura, enlace de YouTube, orden y visibilidad.
- OpenAI: asistente editorial opcional para generar un primer borrador. Requiere `OPENAI_API_KEY`; siempre se debe revisar el texto antes de publicarlo.
- Portal de clientes: registro, inicio de sesión, programas adquiridos y asistentes de IA separados por producto.
- Agenda: horarios sin doble reserva, citas de consulta o entrenamiento y bloqueos manuales desde el CRM.
- Pagos y contabilidad: enlaces de Stripe o Hotmart por producto, verificación, acceso automático, movimientos por producto/moneda y exportación compatible con Excel.
- WhatsApp + IA: vinculación directa mediante QR, sesión cifrada en PostgreSQL, recuperación automática, historial de conversaciones, atención humana y asistente con catálogo dinámico. No requiere Evolution API, token de Meta ni claves de un proveedor de WhatsApp.

## Contenido inicial

El primer arranque crea las tablas y carga únicamente los seis entrenamientos y tres títulos editoriales incluidos en el material entregado. No se añaden reviews, profesionales, métricas clínicas ni certificaciones inventadas.

## Recursos visuales

Los logos de GDC, NFA, NTR, BFT, NTM, ALP y NCO proceden de los archivos oficiales aportados. La fotografía del hero, su adaptación móvil y la tarjeta social fueron generadas específicamente para esta reconstrucción y no sustituyen logotipos oficiales.

## Despliegue en Seenode

El proyecto detecta automáticamente el entorno: usa D1/R2 en Cloudflare y PostgreSQL en Node.js cuando existe `DATABASE_URL`. En Seenode:

1. Crea una base de datos PostgreSQL y asígnala al Web Service.
2. Copia su cadena de conexión completa en la variable `DATABASE_URL`.
3. Configura el build como `npm install --cache .seenode-npm-cache --include=dev --no-audit --no-fund && npm run build:seenode && npm cache clean --force --cache .seenode-npm-cache`. Este comando conserva solo las dependencias de producción, prepara un servidor ligero y elimina la caché de instalación antes de crear la imagen final.
4. Configura el inicio como `npm run start -- --hostname 0.0.0.0 --port 3000` y el puerto como `3000`.
5. Añade las variables administrativas de `.env.example` y vuelve a desplegar.

Variables base obligatorias en Seenode: `DATABASE_URL`, `SITE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (o `ADMIN_PASSWORD_HASH`), `SESSION_SECRET` y `WHATSAPP_NUMBER`.

### Automatización de pagos

- Stripe recibe eventos en `https://TU_DOMINIO/api/webhooks/stripe`. Configura `STRIPE_WEBHOOK_SECRET` con el secreto de firma del endpoint. Con `STRIPE_SECRET_KEY` y un precio numérico mayor que cero, el servidor crea una Checkout Session con retorno a `/pago/resultado`; si el artículo usa un Payment Link, conserva el identificador local mediante `client_reference_id`.
- Hotmart recibe eventos en `https://TU_DOMINIO/api/webhooks/hotmart`. Configura el mismo token de verificación en Hotmart y en `HOTMART_WEBHOOK_TOKEN`, y usa `https://TU_DOMINIO/pago/resultado?provider=hotmart` como página externa de gracias.
- El panel de Productos y Entrenamientos permite guardar el ID externo del producto. El webhook firmado es la única fuente que verifica el pago, crea el movimiento contable y concede o revoca acceso; la URL de retorno nunca concede acceso por sí sola.
- Las consultas usan `STRIPE_CONSULTATION_LINK`. Si se define también un importe en `STRIPE_CONSULTATION_AMOUNT_CENTS`, se crea una sesión dinámica; de lo contrario se utiliza el Payment Link y Stripe informa el importe definitivo en el webhook.

Para activar **WhatsApp + IA**, configura además:

- `OPENAI_API_KEY`: clave secreta de OpenAI para las respuestas automáticas. El QR, los chats y la respuesta humana funcionan sin esta clave.
- `OPENAI_MODEL`: modelo configurable, por defecto `gpt-5.6-luna`.
- `TERMS_VERSION`: versión legal aceptada al registrar una cuenta, por ejemplo `2026-08-31`.

El proceso Node inicia automáticamente un puente local de WhatsApp en una dirección privada, sin publicar un puerto adicional. Las credenciales multidispositivo y sus claves Signal se cifran con una clave derivada de `SESSION_SECRET` antes de guardarse en PostgreSQL. Si la sesión sigue siendo válida, se recupera al reiniciar el servidor; al usar **Desconectar WhatsApp**, se cierra la sesión y se eliminan esas credenciales.

La vinculación tipo WhatsApp Web usa `@whiskeysockets/baileys`, una biblioteca no oficial. No debe utilizarse para spam ni mensajería masiva y puede verse afectada por cambios de WhatsApp. Este servicio necesita el proceso Node persistente de Seenode; una ejecución exclusiva en Cloudflare Workers no puede mantener esa conexión WebSocket de larga duración.

No coloques `OPENAI_API_KEY`, `SESSION_SECRET` ni credenciales de sesión en campos del panel o código cliente. Todas se leen o procesan exclusivamente en el servidor.

Medidas activas: hash bcrypt, sesiones HMAC HttpOnly/Secure/SameSite, verificación de usuario activo y rol en servidor, protección de origen/CSRF, límites de intentos de acceso y formularios, validación Zod, subida restringida por tipo y tamaño, consultas parametrizadas y cabeceras CSP/HSTS/anti-iframe.

Las tablas y los datos iniciales se crean automáticamente en la primera solicitud. En PostgreSQL, los archivos multimedia se guardan junto con sus metadatos para evitar depender de R2.
