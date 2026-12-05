# CISBiblia

Biblia de consulta de **CIS Controls v8.1** para auditores. Reúne los 18 controles y las 153 salvaguardas en fichas cortas con norma, objetivo, evidencia, prueba recomendada y riesgo.

Proyecto de Auditoría de Sistemas. Tema asignado: CIS Controls v8.1.

## Qué hace

- Busca en tiempo real por pregunta, palabra clave o numeral: por ejemplo, «11.2» o «¿cómo protejo las copias de seguridad?».
- Muestra un índice de 30 palabras clave que lleva directo a las fichas relacionadas.
- Cada ficha trae los cinco campos de una ficha de auditoría, en lenguaje sencillo.
- Funciona sin internet después de la primera visita y guarda el avance en el navegador.

## Ejecutar en local

Requiere Node.js 22 o superior.

```bash
npm install
npm start
```

Abre `http://localhost:4170`. No hay login.

Para trabajar con recarga automática:

```bash
npm run dev
```

## Publicar en GitHub Pages

La app no necesita servidor: el build genera la API como JSON estático y publica `public/` en Pages.

1. En el repositorio, abre **Settings → Pages** y elige **Source: GitHub Actions**.
2. Haz push a `main` (o ejecuta a mano el workflow **Desplegar en GitHub Pages**).
3. La app queda en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

El workflow corre las pruebas, valida el catálogo, ejecuta `npm run build:pages` y despliega. Las rutas son relativas, así que funciona en la raíz de un dominio o en el subdirectorio del repo.

`npm start` y `npm run test:e2e` generan esa API automáticamente. También puedes generarla a mano con `npm run build:pages` (queda en `public/api/`, ignorado por Git).

## Pruebas

```bash
npm test
npm run check
npm run test:e2e
```

## Datos

No hay cuentas ni información de auditoría en el servidor. El avance y las evidencias quedan en el navegador. En Ajustes se descarga un respaldo en JSON y se puede importar en otro equipo para continuar.

## Aviso

CISBiblia orienta y documenta; no certifica cumplimiento ni reemplaza una auditoría independiente. No reproduce el texto oficial de CIS Controls. CIS Controls® es una marca de Center for Internet Security, Inc.
