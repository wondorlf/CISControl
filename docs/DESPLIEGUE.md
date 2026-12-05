# CISBiblia — Despliegue en un VPS con dominio

La aplicación se publica en un VPS con Node.js, un servicio de systemd y un proxy
con HTTPS. El servidor solo entrega el catálogo y la API; la auditoría y las
evidencias quedan en el navegador de cada persona.

## Requisitos

- VPS con Linux y Node.js 22 o superior.
- Dominio con un registro **A** (o AAAA) que apunte a la IP del VPS.
- Puertos **80** y **443** abiertos. El puerto de la aplicación no se expone.
- Caddy o Nginx para terminar el certificado.

## 1. Instalar la aplicación

```bash
sudo useradd --system --home /opt/cisbiblia --shell /usr/sbin/nologin cisbiblia
sudo mkdir -p /opt/cisbiblia
sudo chown cisbiblia:cisbiblia /opt/cisbiblia
# Copia el proyecto en /opt/cisbiblia (git clone o rsync)
cd /opt/cisbiblia
sudo -u cisbiblia npm ci --omit=dev
```

## 2. Variables de entorno

Crea `/etc/cisbiblia.env` con permisos `600`:

```ini
PORT=4170
HOST=127.0.0.1
APP_ENTORNO=produccion
APP_URL=https://cisbiblia.tu-dominio.com
```

`APP_URL` debe empezar por `https://` para activar HSTS y la redirección interna
a HTTPS.

## 3. Servicio de systemd

Crea `/etc/systemd/system/cisbiblia.service`:

```ini
[Unit]
Description=CISBiblia
After=network.target

[Service]
Type=simple
User=cisbiblia
Group=cisbiblia
WorkingDirectory=/opt/cisbiblia
EnvironmentFile=/etc/cisbiblia.env
ExecStart=/usr/bin/node server/index.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cisbiblia
sudo systemctl status cisbiblia
```

## 4. HTTPS con Caddy

Crea o edita `/etc/caddy/Caddyfile`:

```caddyfile
cisbiblia.tu-dominio.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:4170
    header {
        -Server
    }
}
```

```bash
sudo systemctl reload caddy
```

Caddy solicita y renueva el certificado de Let's Encrypt automáticamente.

Con Nginx, usa `proxy_pass http://127.0.0.1:4170;` y envía la cabecera
`X-Forwarded-For` con `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`.

## 5. Firewall

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw deny 4170/tcp
sudo ufw enable
```

## 6. Verificar

```bash
curl -I https://cisbiblia.tu-dominio.com
curl -s https://cisbiblia.tu-dominio.com/api/salud
curl -s https://cisbiblia.tu-dominio.com/api/catalogo | head -c 200
```

En el navegador, abre el dominio, busca una salvaguarda y confirma que la ficha
muestre los cinco campos.

## 7. Actualizar

```bash
cd /opt/cisbiblia
git pull
sudo -u cisbiblia npm ci --omit=dev
sudo systemctl restart cisbiblia
```

El Service Worker cambia de versión y descarta la caché anterior.

## GitHub Pages (sin servidor propio)

GitHub Pages solo entrega archivos estáticos, así que la API se genera como JSON
en el build. El cliente pide `./api/<nombre>.json`, no `/api/<nombre>`, y todas
las rutas del HTML, el manifest y el service worker son relativas: la app
funciona tanto en la raíz de un dominio como en
`https://usuario.github.io/repo/`.

El despliegue está en `.github/workflows/pages.yml`:

1. En **Settings → Pages**, elige **Source: GitHub Actions**.
2. Cada push a `main` ejecuta `npm test`, `npm run check`,
   `npm run build:pages` y publica `public/`.
3. Abre `https://usuario.github.io/repo/` (el repo debe ser público o la cuenta
   debe permitir Pages en repositorios privados).

Para un dominio propio, agrégalo en **Settings → Pages → Custom domain**; las
rutas relativas siguen funcionando en la raíz del dominio.

Limitaciones respecto al VPS:

- No hay `POST /api/veredicto`; el veredicto ya se calcula en el navegador.
- No hay logs de servidor ni cabeceras de seguridad de `helmet`. Si necesitas CSP
  u otras cabeceras, usa un proxy delante de Pages.
- El service worker y la instalación como PWA funcionan porque Pages sirve por
  HTTPS.
- `public/api/` es generado y no se versiona; si publicas desde una rama en vez
  de con Actions, ejecuta `npm run build:pages` antes de subirlo.

## Operación

- No hay usuarios, sesiones ni contraseñas en el servidor.
- No se registran datos de auditoría ni contenido de evidencias.
- El respaldo de la aplicación es el código y el archivo `.env`. Los datos de
  cada auditoría los descarga la persona desde Ajustes en un JSON.
